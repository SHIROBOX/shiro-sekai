import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { I18nService } from '../../core/i18n.service';
import {
  Player,
  SwissRoundData,
  computeStandings,
  generateRoundPairings
} from './swiss-engine';
import { crc32, exportSwissTournamentToXlsx } from './swiss-excel';
import { SwissRoundPage } from './swiss-round';
import { SwissRoundBoardPage } from './swiss-round-board';
import { SwissRoundRegisterPage } from './swiss-round-register';
import { LoginPage } from '../login/login';
import { SWISS_ROUND_TRANSLATIONS } from './swiss-round.i18n';
import {
  decodeSwissBoardSnapshot,
  encodeSwissBoardSnapshot,
  readSwissState,
  storageKeyForSession,
  writeSwissState
} from './swiss-round-storage';
import { SwissRoundTimerPage } from './swiss-round-timer';

function makePlayers(count: number): Player[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `ผู้เล่น ${i + 1}`,
    seed: i + 1,
    dropped: false
  }));
}

function readZipFileEntries(bytes: Uint8Array): Map<string, string> {
  const entries = new Map<string, string>();
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  let offset = 0;

  while (offset + 30 <= bytes.length && dv.getUint32(offset, true) === 0x04034b50) {
    const expectedCrc = dv.getUint32(offset + 14, true);
    const size = dv.getUint32(offset + 18, true);
    const nameLen = dv.getUint16(offset + 26, true);
    const extraLen = dv.getUint16(offset + 28, true);
    const name = decoder.decode(bytes.subarray(offset + 30, offset + 30 + nameLen));
    const dataStart = offset + 30 + nameLen + extraLen;
    const data = bytes.subarray(dataStart, dataStart + size);
    expect(crc32(data)).toBe(expectedCrc);
    entries.set(name, decoder.decode(data));
    offset = dataStart + size;
  }
  return entries;
}

describe('swiss-engine', () => {
  it('pairs 8 players for 3 rounds without rematches and matches top score brackets', () => {
    const players = makePlayers(8);
    const rounds: SwissRoundData[] = [];
    const seenPairs = new Set<string>();

    for (let r = 1; r <= 3; r++) {
      const matches = generateRoundPairings(players, rounds, {
        roundNumber: r,
        shuffleRound1: false
      });
      expect(matches).toHaveLength(4);

      for (const m of matches) {
        expect(m.isRematch).toBe(false);
        const key = [m.player1Id, m.player2Id!].sort().join(':');
        expect(seenPairs.has(key)).toBe(false);
        seenPairs.add(key);

        // Higher seed (lower id) wins 12 - 10
        m.score1 = 12;
        m.score2 = 10;
        m.outcome = 'p1_win';
      }
      rounds.push({ roundNumber: r, durationMinutes: 45, matches, status: 'completed' });
    }

    const standings = computeStandings(players, rounds);
    expect(standings[0].matchPoints).toBe(9);
  });

  it('assigns BYE fairly without repeating BYE on 5 active players across 3 rounds', () => {
    const players = makePlayers(5);
    const rounds: SwissRoundData[] = [];
    const byeRecipients: string[] = [];

    for (let r = 1; r <= 3; r++) {
      const matches = generateRoundPairings(players, rounds, {
        roundNumber: r,
        shuffleRound1: false
      });
      const byeMatch = matches.find(m => m.outcome === 'bye')!;
      expect(byeMatch).toBeTruthy();
      expect(byeRecipients).not.toContain(byeMatch.player1Id);
      byeRecipients.push(byeMatch.player1Id);

      for (const m of matches) {
        if (m.outcome === 'pending') {
          m.score1 = 10;
          m.score2 = 8;
          m.outcome = 'p1_win';
        }
      }
      rounds.push({ roundNumber: r, durationMinutes: 30, matches, status: 'completed' });
    }
    expect(new Set(byeRecipients).size).toBe(3);
  });

  it('ranks standings 3-1-0 and uses total points / point diff when percentages tie', () => {
    const players = makePlayers(4);
    // p1 beats p3 (12:6 -> Pt% = 66.7%, Diff +6, PF 12)
    // p2 beats p4 (10:5 -> Pt% = 66.7%, Diff +5, PF 10)
    // Both p1 and p2 have 3 pts, same OMW% (33.3% floor), and identical Point% (66.7%).
    // p1 must rank #1 over p2 because p1 has higher Point Diff (+6 vs +5) and PF (12 vs 10).
    const rounds: SwissRoundData[] = [
      {
        roundNumber: 1,
        durationMinutes: 45,
        status: 'completed',
        matches: [
          { id: 'r1-t1', tableNumber: 1, player1Id: 'p2', player2Id: 'p4', score1: 10, score2: 5, outcome: 'p1_win', isRematch: false },
          { id: 'r1-t2', tableNumber: 2, player1Id: 'p1', player2Id: 'p3', score1: 12, score2: 6, outcome: 'p1_win', isRematch: false }
        ]
      }
    ];

    const standings = computeStandings(players, rounds);
    expect(standings.map(s => s.player.id)).toEqual(['p1', 'p2', 'p4', 'p3']);
    expect(standings[0].matchPoints).toBe(3);
    expect(standings[0].pointWinPct).toBeCloseTo(2 / 3, 5);
    expect(standings[1].pointWinPct).toBeCloseTo(2 / 3, 5);
    expect(standings[0].pointDiff).toBe(6);
    expect(standings[1].pointDiff).toBe(5);
  });
});

describe('swiss-excel', () => {
  it('generates a valid multi-sheet XLSX archive with Thai text and exact CRC32 checksums', () => {
    const players = makePlayers(2);
    const rounds: SwissRoundData[] = [
      {
        roundNumber: 1,
        durationMinutes: 30,
        status: 'completed',
        matches: [
          { id: 'r1-t1', tableNumber: 1, player1Id: 'p1', player2Id: 'p2', score1: 12, score2: 10, outcome: 'p1_win', isRematch: false }
        ]
      }
    ];
    const standings = computeStandings(players, rounds);
    const bytes = exportSwissTournamentToXlsx({
      tournamentName: 'การแข่งขันทดสอบ',
      totalRounds: 2,
      roundMinutes: 30,
      players,
      rounds,
      standings
    });

    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    const entries = readZipFileEntries(bytes);
    expect(entries.has('xl/worksheets/sheet1.xml')).toBe(true);
    expect(entries.has('xl/worksheets/sheet2.xml')).toBe(true);
    expect(entries.has('xl/worksheets/sheet3.xml')).toBe(true);
    expect(entries.get('xl/worksheets/sheet1.xml')).toContain('ผู้เล่น 1');
    expect(entries.get('xl/worksheets/sheet1.xml')).toContain('<v>12</v>');
    expect(entries.get('xl/worksheets/sheet3.xml')).toContain('การแข่งขันทดสอบ');
  });
});

describe('SwissRoundPage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('shows entry mode cards first, enters normal Swiss Round on guest choice, and runs a full 2-round tournament', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const i18n = TestBed.inject(I18nService);
    i18n.setLanguage('th');

    const fixture = TestBed.createComponent(SwissRoundPage);
    const comp = fixture.componentInstance as any;
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;

    // Initial entry shows the two choice cards before the Swiss Round workspace
    const guestCard = host.querySelector('button.entry-card-guest') as HTMLButtonElement | null;
    const organizerCard = host.querySelector('button.entry-card-organizer') as HTMLButtonElement | null;
    expect(guestCard).not.toBeNull();
    expect(organizerCard).not.toBeNull();
    expect(guestCard?.textContent).toContain('สร้าง Match โดยที่ไม่ต้อง Login');
    expect(organizerCard?.textContent).toContain('Login สำหรับผู้จัดการแข่งขัน');
    expect(host.querySelector('.entry-choice-head')).toBeNull();
    expect(host.querySelector('.sr-workspace')).toBeNull();

    guestCard!.click();
    fixture.detectChanges();
    expect(host.querySelector('.entry-choice-section')).toBeNull();
    expect(host.querySelector('.sr-workspace')).not.toBeNull();

    expect(host.querySelector('.session-bar')).toBeNull();
    expect(host.querySelector('a.btn-new-session')).toBeNull();
    expect(host.querySelector('.sr-workspace')?.textContent).not.toContain('เปลี่ยนรูปแบบ');
    expect(host.querySelector('.sr-workspace')?.textContent).not.toContain('สร้างรายการแข่งขันใหม่');
    expect(host.querySelector('.user-account-section')).toBeNull();
    expect(host.querySelector('.json-guide')?.textContent).toContain('ต่ำสุด 1 – สูงสุด 20 รอบ');
    expect(host.querySelector('.json-guide')?.textContent).toContain('Final Podium');

    // Verify 4 steps: 1. Setup, 2. Players, 3. Pairings & Timer, 4. Final Results
    const stepPills = Array.from(host.querySelectorAll('.sr-steps .step-pill'));
    expect(stepPills.map(el => el.textContent?.trim())).toEqual([
      '1. ตั้งค่าการแข่งขัน',
      '2. ลงทะเบียนผู้เข้าแข่งขัน',
      '3. จับคู่และแข่งขัน',
      '4. สรุปผลรางวัล'
    ]);

    // Step 1 (Setup): Configure 2 rounds, 30 min, then go to Step 2 (Players)
    expect(host.querySelector('#sr-name')).not.toBeNull();
    expect(host.textContent).toContain('กำหนดได้ต่ำสุด 1 รอบ · สูงสุด 20 รอบ');
    expect(host.querySelector('#sr-bulk')).toBeNull();
    comp.updateTotalRounds(2);
    comp.updateRoundMinutes(30);
    comp.shuffleRound1.set(false);
    (host.querySelector('.launch-bar .btn-primary') as HTMLButtonElement).click();
    fixture.detectChanges();

    // Step 2 (Players): Add 4 players
    expect(comp.setupStep()).toBe(2);
    expect(host.querySelector('#sr-bulk')).not.toBeNull();
    comp.bulkInput.set('Alpha\nBeta\nGamma\nDelta');
    comp.addBulkPlayers();
    fixture.detectChanges();
    expect(comp.players().length).toBe(4);

    // Before generating Round 1 pairings, user can return to Step 1 & back to Step 2 freely
    (stepPills[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(comp.setupStep()).toBe(1);
    expect(host.querySelector('#sr-name')).not.toBeNull();
    expect(host.textContent).toContain('จำนวนรอบแนะนำสำหรับ 4 คน: 2 รอบ');

    (stepPills[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(comp.setupStep()).toBe(2);
    expect(host.querySelectorAll('.roster-table tbody tr').length).toBe(4);

    // Edit a player via Modal inside the Registered Players card
    const editBtn = Array.from(host.querySelectorAll('.roster-table button')).find(btn =>
      btn.textContent?.includes('แก้ไข')
    ) as HTMLButtonElement;
    editBtn.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(host.querySelector('.edit-modal')).not.toBeNull();

    const nameInput = host.querySelector('#edit-player-name') as HTMLInputElement;
    const noteInput = host.querySelector('#edit-player-note') as HTMLInputElement;
    nameInput.value = 'Alpha Pro';
    nameInput.dispatchEvent(new Event('input'));
    noteInput.value = 'Team A';
    noteInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (host.querySelector('.edit-modal-form button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(host.querySelector('.edit-modal')).toBeNull();
    expect(host.querySelector('.roster-table')?.textContent).toContain('Alpha Pro');
    expect(host.querySelector('.roster-table')?.textContent).toContain('Team A');

    // Revert back to Alpha for clarity before pairings
    comp.updatePlayerInfo({ id: comp.players()[0].id, name: 'Alpha', note: undefined });
    fixture.detectChanges();

    // Step 3: Start tournament -> Round 1 pairings generated; Step 1 & 2 pills lock
    comp.startTournament();
    fixture.detectChanges();
    expect(comp.phase()).toBe('active');
    expect((stepPills[0] as HTMLButtonElement).disabled).toBe(true);
    expect((stepPills[1] as HTMLButtonElement).disabled).toBe(true);
    comp.goToSetupStep(1);
    expect(comp.phase()).toBe('active');
    expect(comp.setupStep()).toBe(2);
    expect(host.textContent).toContain('Swiss Round รอบที่ 1 / 2');
    expect(host.textContent).toContain('30:00');
    expect(host.querySelector('.toolbar-split .toolbar-right')?.textContent).not.toContain('รีเซ็ตทั้งหมด');
    const openTimerLink: HTMLAnchorElement | null = host.querySelector('a.btn-open-timer');
    expect(openTimerLink?.getAttribute('href')).toBe(`/tools/swiss-round/timer?session=${comp.sessionId()}`);
    expect(openTimerLink?.getAttribute('target')).toBe('_blank');

    // Step 4: Start timer
    comp.startRoundTimer();
    fixture.detectChanges();
    expect(comp.timerRunning()).toBe(true);
    expect(host.textContent).toContain('กำลังแข่งขัน');

    // Step 5: Record Round 1 scores (12 vs 10 and 9 vs 9)
    const r1Matches = comp.currentRound()!.matches;
    comp.updateMatchScore(1, r1Matches[0].id, 1, 12);
    comp.updateMatchScore(1, r1Matches[0].id, 2, 10);
    comp.updateMatchScore(1, r1Matches[1].id, 1, 9);
    comp.updateMatchScore(1, r1Matches[1].id, 2, 9);
    fixture.detectChanges();

    expect(comp.pendingMatchCount()).toBe(0);
    expect(host.textContent).toContain('12 ต่อ 10');

    // Advance to Round 2
    comp.advanceOrFinishRound();
    fixture.detectChanges();
    expect(host.textContent).toContain('Swiss Round รอบที่ 2 / 2');

    // Record Round 2 scores
    const r2Matches = comp.currentRound()!.matches;
    comp.updateMatchScore(2, r2Matches[0].id, 1, 15);
    comp.updateMatchScore(2, r2Matches[0].id, 2, 8);
    comp.updateMatchScore(2, r2Matches[1].id, 1, 11);
    comp.updateMatchScore(2, r2Matches[1].id, 2, 7);
    fixture.detectChanges();

    // Step 6: Finish tournament -> Top 3 podium displayed
    comp.advanceOrFinishRound();
    fixture.detectChanges();
    expect(comp.phase()).toBe('summary');
    expect(host.textContent).toContain('ผู้ชนะเลิศ (อันดับ 1)');
    expect(host.textContent).toContain('รองชนะเลิศอันดับ 1 (อันดับ 2)');
    expect(host.textContent).toContain('รองชนะเลิศอันดับ 2 (อันดับ 3)');

    // Guest summary shows "จบ Tournament" instead of New Tournament / Reset Everything
    const podiumToolbar = host.querySelector('.podium-section .toolbar-right')!;
    expect(podiumToolbar.textContent).toContain('จบ Tournament');
    expect(podiumToolbar.textContent).not.toContain('จัดแข่งใหม่ (ใช้รายชื่อเดิม)');
    expect(podiumToolbar.textContent).not.toContain('รีเซ็ตทั้งหมด');

    const endBtn = Array.from(podiumToolbar.querySelectorAll('button')).find(btn =>
      btn.textContent?.includes('จบ Tournament')
    )!;
    endBtn.click();
    fixture.detectChanges();
    expect(comp.phase()).toBe('setup');
    expect(comp.players()).toEqual([]);
    expect(comp.rounds()).toEqual([]);
  });

  it('isolates tournaments by session ID and keeps previous sessions intact when starting a new session', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(SwissRoundPage);
    const comp = fixture.componentInstance as any;
    fixture.detectChanges();
    comp.enterGuestMode();
    fixture.detectChanges();

    const firstSession = comp.sessionId();
    expect(firstSession).toMatch(/^[a-z0-9]{8}$/);

    comp.tournamentName.set('Tournament One');
    comp.bulkInput.set('P1\nP2');
    comp.addBulkPlayers();
    fixture.detectChanges();

    expect(readSwissState(firstSession)?.tournamentName).toBe('Tournament One');

    comp.startNewSession();
    fixture.detectChanges();
    const secondSession = comp.sessionId();

    expect(secondSession).not.toBe(firstSession);
    expect(comp.players()).toEqual([]);
    expect(readSwissState(firstSession)?.players).toHaveLength(2);
    expect(readSwissState(secondSession)?.players).toHaveLength(0);
  });

  it('redirects to login when not authenticated and enters Swiss Round directly when already logged in', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'tools/swiss-round', component: SwissRoundPage },
          { path: 'login', component: LoginPage }
        ])
      ]
    });
    const http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(SwissRoundPage);
    fixture.detectChanges();

    // Case 1: Not logged in -> redirects to /login
    http.expectOne('/api/auth/me').flush({ authenticated: false, user: null });
    fixture.detectChanges();

    const organizerCard = fixture.nativeElement.querySelector('button.entry-card-organizer') as HTMLButtonElement;
    organizerCard.click();
    await fixture.whenStable();
    expect(router.url).toBe('/login?redirect=%2Ftools%2Fswiss-round');

    // Case 2: Already logged in -> enters Swiss Round workspace directly without redirecting to /login
    await router.navigateByUrl('/tools/swiss-round');
    const loggedFixture = TestBed.createComponent(SwissRoundPage);
    loggedFixture.detectChanges();
    http.expectOne('/api/auth/me').flush({
      authenticated: true,
      user: {
        id: 1,
        username: 'shiro_01',
        email: 'shiro@gmail.com',
        displayName: 'Shiro-chan',
        createdAt: '2027-01-02T12:00:00Z'
      }
    });
    loggedFixture.detectChanges();

    const loggedHost: HTMLElement = loggedFixture.nativeElement;
    const card2 = loggedHost.querySelector('button.entry-card-organizer') as HTMLButtonElement;
    expect(card2.textContent).toContain('Shiro-chan');
    card2.click();
    await loggedFixture.whenStable();
    http.expectOne('/api/swiss/tournaments').flush([]);
    loggedFixture.detectChanges();

    expect(loggedHost.querySelector('.sr-workspace')).not.toBeNull();
    expect(loggedHost.querySelector('.session-bar')).toBeNull();
    expect(loggedHost.querySelector('a.btn-new-session')).toBeNull();

    const userSection = loggedHost.querySelector('.user-account-section')!;
    const guideSection = loggedHost.querySelector('section.json-guide:last-of-type')!;
    expect(userSection.querySelector('#sr-user-title')?.textContent?.trim()).toBe('User');
    expect(userSection.textContent).toContain('Shiro-chan');
    expect(userSection.textContent).toContain('Logout');
    expect(userSection.textContent).toContain('History (0)');
    expect(userSection.compareDocumentPosition(guideSection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    http.verify();
  });

  it('saves organizer tournaments to backend and opens match history with status viewer', () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    });
    const i18n = TestBed.inject(I18nService);
    i18n.setLanguage('th');
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SwissRoundPage);
    const comp = fixture.componentInstance as any;
    fixture.detectChanges();

    http.expectOne('/api/auth/me').flush({
      authenticated: true,
      user: {
        id: 1,
        username: 'shiro_01',
        email: 'shiro@gmail.com',
        displayName: 'Shiro-chan',
        createdAt: '2027-01-02T12:00:00Z'
      }
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('button.entry-card-organizer') as HTMLButtonElement).click();
    http.expectOne('/api/swiss/tournaments').flush([]);
    fixture.detectChanges();

    comp.tournamentName.set('Bangkok Grand Prix');
    comp.shuffleRound1.set(false);
    comp.bulkInput.set('Alpha\nBeta\nGamma\nDelta');
    comp.addBulkPlayers();
    comp.startTournament();
    fixture.detectChanges();

    const sid = comp.sessionId();
    const putReq = http.expectOne(`/api/swiss/tournaments/session/${sid}`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body.tournamentName).toBe('Bangkok Grand Prix');
    expect(putReq.request.body.phase).toBe('active');
    expect(putReq.request.body.players).toHaveLength(4);
    expect(putReq.request.body.rounds).toHaveLength(1);

    const savedDetail = {
      id: 77,
      sessionCode: sid,
      ...putReq.request.body,
      currentRoundNumber: 1,
      createdAt: '2027-01-02T14:00:00Z',
      updatedAt: '2027-01-02T14:05:00Z'
    };
    putReq.flush(savedDetail);
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    const userCard = host.querySelector('.user-card')!;
    expect(userCard.textContent).toContain('บันทึกแล้ว');
    expect(userCard.textContent).toContain('History (1)');
    expect(host.querySelector('.tournament-history-section')).toBeNull();

    // Open ## Tournament History via History button inside ## User card
    comp.toggleHistoryPanel();
    fixture.detectChanges();
    const historySection = host.querySelector('.tournament-history-section')!;
    expect(historySection.querySelector('#sr-history-title')?.textContent?.trim()).toBe('Tournament History');
    const historyPanel = historySection.querySelector('.history-panel')!;
    const headers = Array.from(historyPanel.querySelectorAll('.history-table thead th')).map(
      el => el.textContent?.trim()
    );
    expect(headers).toEqual([
      'Tournament Name',
      'จำนวน Player',
      'จำนวน Matches',
      'วันที่สร้างรายการแข่งขัน',
      'วันเวลา Updated ล่าสุด',
      'Session ID',
      'ชื่อผู้ชนะ',
      'สถานะ Match',
      'จัดการ'
    ]);
    const rowText = historyPanel.querySelector('.history-table tbody tr')?.textContent ?? '';
    expect(rowText).toContain('Bangkok Grand Prix');
    expect(rowText).toContain('4');
    expect(rowText).toContain('0/2 แมตช์');
    expect(rowText).toContain(sid);
    expect(rowText).toContain('กำลังแข่งขัน · รอบ 1/3');

    (historyPanel.querySelector('.hc-actions button') as HTMLButtonElement).click();
    http.expectOne('/api/swiss/tournaments/77').flush(savedDetail);
    fixture.detectChanges();

    const drawer = host.querySelector('.detail-drawer')!;
    expect(drawer.textContent).toContain('Alpha');
    expect(drawer.textContent).toContain('Beta');
    expect(drawer.textContent).toContain('โต๊ะ 1');
    http.verify();
  });

  it('auto-shows saved history on another device and resumes matches seamlessly after logout', () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap({ mode: 'organizer' }) },
            queryParams: of({ mode: 'organizer' })
          }
        }
      ]
    });
    const i18n = TestBed.inject(I18nService);
    i18n.setLanguage('th');
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SwissRoundPage);
    const comp = fixture.componentInstance as any;
    fixture.detectChanges();

    http.expectOne('/api/auth/me').flush({
      authenticated: true,
      user: {
        id: 2,
        username: 'to_02',
        email: 'to@gmail.com',
        displayName: 'Organize TO',
        createdAt: '2027-01-02T12:00:00Z'
      }
    });

    const players: Player[] = makePlayers(4);
    const rounds: SwissRoundData[] = [
      {
        roundNumber: 1,
        durationMinutes: 45,
        status: 'completed',
        matches: [
          { id: 'r1-t1', tableNumber: 1, player1Id: 'p1', player2Id: 'p2', score1: 12, score2: 8, outcome: 'p1_win', isRematch: false },
          { id: 'r1-t2', tableNumber: 2, player1Id: 'p3', player2Id: 'p4', score1: 10, score2: 11, outcome: 'p2_win', isRematch: false }
        ]
      },
      {
        roundNumber: 2,
        durationMinutes: 45,
        status: 'paired',
        matches: [
          { id: 'r2-t1', tableNumber: 1, player1Id: 'p1', player2Id: 'p4', score1: null, score2: null, outcome: 'pending', isRematch: false },
          { id: 'r2-t2', tableNumber: 2, player1Id: 'p2', player2Id: 'p3', score1: null, score2: null, outcome: 'pending', isRematch: false }
        ]
      }
    ];

    http.expectOne('/api/swiss/tournaments').flush([
      {
        id: 88,
        sessionCode: 'device1a',
        tournamentName: 'Chiang Mai Open',
        phase: 'active',
        totalRounds: 3,
        currentRoundNumber: 2,
        roundMinutes: 45,
        playerCount: 4,
        totalMatches: 4,
        completedMatches: 2,
        championName: null,
        createdAt: '2027-01-02T11:00:00Z',
        updatedAt: '2027-01-02T13:00:00Z'
      }
    ]);
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    const userCard = host.querySelector('.user-card')!;
    expect(userCard.textContent).toContain('Organize TO');
    expect(userCard.textContent).toContain('History (1)');
    expect(userCard.textContent).toContain('สร้าง Tournament ใหม่');
    expect(userCard.textContent).toContain('Logout');
    expect(host.querySelector('.tournament-history-section')).toBeNull();

    // Press History button inside ## User card -> shows ## Tournament History
    comp.toggleHistoryPanel();
    fixture.detectChanges();
    expect(host.querySelector('#sr-history-title')?.textContent?.trim()).toBe('Tournament History');
    expect(host.querySelector('.history-panel')?.textContent).toContain('Chiang Mai Open');
    expect(host.querySelector('.history-panel')?.textContent).toContain('กำลังแข่งขัน · รอบ 2/3');
    expect(host.querySelector('.history-panel')?.textContent).toContain('2/4 แมตช์');

    // Resume saved tournament onto clean browser/device
    const resumeBtn = host.querySelector('.h-btn-resume') as HTMLButtonElement;
    resumeBtn.click();
    http.expectOne('/api/swiss/tournaments/88').flush({
      id: 88,
      sessionCode: 'device1a',
      tournamentName: 'Chiang Mai Open',
      phase: 'active',
      totalRounds: 3,
      currentRoundNumber: 2,
      roundMinutes: 45,
      shuffleRound1: false,
      activeTab: 'current',
      remainingSeconds: 2700,
      timerRunning: false,
      deadlineMs: null,
      soundAlert: true,
      championName: null,
      players,
      rounds,
      createdAt: '2027-01-02T11:00:00Z',
      updatedAt: '2027-01-02T13:00:00Z'
    });
    fixture.detectChanges();

    expect(comp.sessionId()).toBe('device1a');
    expect(host.querySelector('.history-panel')).toBeNull();
    expect(host.textContent).toContain('Swiss Round รอบที่ 2 / 3');

    // Recording a match updates the resumed remote session
    comp.setMatchOutcome(2, 'r2-t1', 'p1_win');
    const saveResumedReq = http.expectOne('/api/swiss/tournaments/session/device1a');
    expect(saveResumedReq.request.method).toBe('PUT');
    saveResumedReq.flush({
      id: 88,
      sessionCode: 'device1a',
      tournamentName: 'Chiang Mai Open',
      phase: 'active',
      totalRounds: 3,
      currentRoundNumber: 2,
      roundMinutes: 45,
      shuffleRound1: false,
      activeTab: 'current',
      remainingSeconds: 2700,
      timerRunning: false,
      deadlineMs: null,
      soundAlert: true,
      championName: null,
      players,
      rounds: comp.rounds(),
      createdAt: '2027-01-02T11:00:00Z',
      updatedAt: '2027-01-02T13:05:00Z'
    });

    // Logging out rotates away from device1a and returns to mode chooser
    comp.logoutOrganizer();
    http.expectOne('/api/auth/logout').flush({ authenticated: false, user: null });
    fixture.detectChanges();
    expect(comp.entryMode()).toBe('choose');
    expect(comp.sessionId()).not.toBe('device1a');
    expect(host.querySelector('.sr-workspace')).toBeNull();
    http.verify();
  });

  it('shows save-and-end button in logged-in Final Podium and marks history status ended', () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    });
    const i18n = TestBed.inject(I18nService);
    i18n.setLanguage('th');
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SwissRoundPage);
    const comp = fixture.componentInstance as any;
    fixture.detectChanges();

    http.expectOne('/api/auth/me').flush({
      authenticated: true,
      user: {
        id: 5,
        username: 'champ_org',
        email: 'champ@gmail.com',
        displayName: 'Champ TO',
        createdAt: '2027-01-02T12:00:00Z'
      }
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('button.entry-card-organizer') as HTMLButtonElement).click();
    http.expectOne('/api/swiss/tournaments').flush([]);
    fixture.detectChanges();

    comp.updateTotalRounds(1);
    comp.shuffleRound1.set(false);
    comp.bulkInput.set('P1\nP2');
    comp.addBulkPlayers();
    comp.startTournament();

    const sid = comp.sessionId();
    http.expectOne(`/api/swiss/tournaments/session/${sid}`).flush({
      id: 99,
      sessionCode: sid,
      tournamentName: 'SHIRO SEKAI Swiss Cup',
      phase: 'active',
      totalRounds: 1,
      currentRoundNumber: 1,
      roundMinutes: 45,
      shuffleRound1: false,
      activeTab: 'current',
      remainingSeconds: 2700,
      timerRunning: false,
      deadlineMs: null,
      soundAlert: true,
      championName: null,
      players: comp.players(),
      rounds: comp.rounds(),
      createdAt: '2027-01-02T15:00:00Z',
      updatedAt: '2027-01-02T15:01:00Z'
    });

    const matchId = comp.currentRound()!.matches[0].id;
    comp.setMatchOutcome(1, matchId, 'p1_win');
    http.expectOne(`/api/swiss/tournaments/session/${sid}`).flush({
      id: 99,
      sessionCode: sid,
      tournamentName: 'SHIRO SEKAI Swiss Cup',
      phase: 'active',
      totalRounds: 1,
      currentRoundNumber: 1,
      roundMinutes: 45,
      shuffleRound1: false,
      activeTab: 'current',
      remainingSeconds: 2700,
      timerRunning: false,
      deadlineMs: null,
      soundAlert: true,
      championName: null,
      players: comp.players(),
      rounds: comp.rounds(),
      createdAt: '2027-01-02T15:00:00Z',
      updatedAt: '2027-01-02T15:02:00Z'
    });

    comp.advanceOrFinishRound();
    http.expectOne(`/api/swiss/tournaments/session/${sid}`).flush({
      id: 99,
      sessionCode: sid,
      tournamentName: 'SHIRO SEKAI Swiss Cup',
      phase: 'summary',
      totalRounds: 1,
      currentRoundNumber: 1,
      roundMinutes: 45,
      shuffleRound1: false,
      activeTab: 'current',
      remainingSeconds: 2700,
      timerRunning: false,
      deadlineMs: null,
      soundAlert: true,
      championName: 'P1',
      players: comp.players(),
      rounds: comp.rounds(),
      createdAt: '2027-01-02T15:00:00Z',
      updatedAt: '2027-01-02T15:03:00Z'
    });
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    const podiumToolbar = host.querySelector('.podium-section .toolbar-right')!;
    expect(podiumToolbar.textContent).toContain('บันทึกและจบ Tournament');
    expect(podiumToolbar.textContent).not.toContain('จัดแข่งใหม่ (ใช้รายชื่อเดิม)');
    expect(podiumToolbar.textContent).not.toContain('รีเซ็ตทั้งหมด');

    const saveEndBtn = Array.from(podiumToolbar.querySelectorAll('button')).find(btn =>
      btn.textContent?.includes('บันทึกและจบ Tournament')
    )!;
    saveEndBtn.click();

    const finalPut = http.expectOne(`/api/swiss/tournaments/session/${sid}`);
    expect(finalPut.request.method).toBe('PUT');
    expect(finalPut.request.body.phase).toBe('summary');
    finalPut.flush({
      id: 99,
      sessionCode: sid,
      tournamentName: 'SHIRO SEKAI Swiss Cup',
      phase: 'summary',
      totalRounds: 1,
      currentRoundNumber: 1,
      roundMinutes: 45,
      shuffleRound1: false,
      activeTab: 'current',
      remainingSeconds: 2700,
      timerRunning: false,
      deadlineMs: null,
      soundAlert: true,
      championName: 'P1',
      players: comp.players(),
      rounds: comp.rounds(),
      createdAt: '2027-01-02T15:00:00Z',
      updatedAt: '2027-01-02T15:04:00Z'
    });
    fixture.detectChanges();

    expect(comp.phase()).toBe('setup');
    expect(comp.sessionId()).not.toBe(sid);
    expect(host.querySelector('.history-panel')?.textContent).toContain('สิ้นสุดการแข่งขัน');
    http.verify();
  });

  it('provides complete Swiss Round translations across all 17 languages', () => {
    const referenceKeys = Object.keys(SWISS_ROUND_TRANSLATIONS['en']);
    for (const [code, dict] of Object.entries(SWISS_ROUND_TRANSLATIONS)) {
      const missing = referenceKeys.filter(k => !(k in dict));
      expect(missing, `${code} is missing keys`).toEqual([]);
    }
  });
});

describe('SwissRoundTimerPage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('displays persisted round and remaining time and updates on matching session storage events only', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ session: 'cup2027a' }) } }
        }
      ]
    });
    const i18n = TestBed.inject(I18nService);
    i18n.setLanguage('th');

    writeSwissState('cup2027a', {
      sessionId: 'cup2027a',
      phase: 'active',
      tournamentName: 'SHIRO Cup 2027',
      totalRounds: 4,
      roundMinutes: 45,
      shuffleRound1: false,
      players: makePlayers(4),
      rounds: [
        {
          roundNumber: 2,
          durationMinutes: 45,
          status: 'running',
          matches: [
            { id: 'r2-t1', tableNumber: 1, player1Id: 'p1', player2Id: 'p2', score1: 12, score2: 10, outcome: 'p1_win', isRematch: false },
            { id: 'r2-t2', tableNumber: 2, player1Id: 'p3', player2Id: 'p4', score1: null, score2: null, outcome: 'pending', isRematch: false }
          ]
        }
      ],
      activeTab: 'current',
      remainingSeconds: 185,
      timerRunning: false,
      deadlineMs: null,
      soundAlert: true
    });

    const fixture = TestBed.createComponent(SwissRoundTimerPage);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.textContent).toContain('SHIRO Cup 2027');
    expect(host.textContent).toContain('Swiss Round รอบที่ 2 / 4');
    expect(host.querySelector('.giant-clock')?.textContent?.trim()).toBe('03:05');
    expect(host.querySelector('.timer-topbar')).toBeNull();
    expect(host.querySelector('.board-meta')).toBeNull();
    expect(host.querySelector('.sync-note')).toBeNull();
    expect(host.querySelector('.spectator-board .btn-fs')).not.toBeNull();

    // Update from another session should NOT affect cup2027a
    writeSwissState('other999', {
      sessionId: 'other999',
      phase: 'active',
      tournamentName: 'Other Cup',
      totalRounds: 2,
      roundMinutes: 10,
      shuffleRound1: false,
      players: makePlayers(2),
      rounds: [{ roundNumber: 1, durationMinutes: 10, status: 'running', matches: [] }],
      activeTab: 'current',
      remainingSeconds: 60,
      timerRunning: false,
      deadlineMs: null,
      soundAlert: true
    });
    window.dispatchEvent(new StorageEvent('storage', { key: storageKeyForSession('other999') }));
    fixture.detectChanges();
    expect(host.textContent).toContain('SHIRO Cup 2027');
    expect(host.querySelector('.giant-clock')?.textContent?.trim()).toBe('03:05');

    // Update on the matching session updates the timer view
    writeSwissState('cup2027a', {
      sessionId: 'cup2027a',
      phase: 'active',
      tournamentName: 'SHIRO Cup 2027',
      totalRounds: 4,
      roundMinutes: 45,
      shuffleRound1: false,
      players: makePlayers(4),
      rounds: [
        {
          roundNumber: 3,
          durationMinutes: 45,
          status: 'paired',
          matches: [
            { id: 'r3-t1', tableNumber: 1, player1Id: 'p1', player2Id: 'p3', score1: null, score2: null, outcome: 'pending', isRematch: false },
            { id: 'r3-t2', tableNumber: 2, player1Id: 'p2', player2Id: 'p4', score1: null, score2: null, outcome: 'pending', isRematch: false }
          ]
        }
      ],
      activeTab: 'current',
      remainingSeconds: 2700,
      timerRunning: false,
      deadlineMs: null,
      soundAlert: true
    });

    window.dispatchEvent(new StorageEvent('storage', { key: storageKeyForSession('cup2027a') }));
    fixture.detectChanges();

    expect(host.textContent).toContain('Swiss Round รอบที่ 3 / 4');
    expect(host.querySelector('.giant-clock')?.textContent?.trim()).toBe('45:00');
  });

  it('displays QR code with round caption in bottom-left corner when qrShare is present', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ session: 'qrshow01' }) } }
        }
      ]
    });
    const i18n = TestBed.inject(I18nService);
    i18n.setLanguage('th');

    writeSwissState('qrshow01', {
      sessionId: 'qrshow01',
      phase: 'active',
      tournamentName: 'SHIRO Card Cup',
      totalRounds: 3,
      roundMinutes: 30,
      shuffleRound1: false,
      players: makePlayers(4),
      rounds: [
        { roundNumber: 1, durationMinutes: 30, status: 'completed', matches: [] },
        { roundNumber: 2, durationMinutes: 30, status: 'running', matches: [] }
      ],
      activeTab: 'current',
      remainingSeconds: 1200,
      timerRunning: false,
      deadlineMs: null,
      soundAlert: true,
      qrShare: {
        roundNumber: 2,
        url: 'http://localhost/tools/swiss-round/board?session=qrshow01&round=2',
        dataUrl: 'data:image/png;base64,iVBORw0KGgo='
      }
    });

    const fixture = TestBed.createComponent(SwissRoundTimerPage);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;

    const qrBox = host.querySelector('.qr-corner-box') as HTMLAnchorElement | null;
    expect(qrBox).not.toBeNull();
    expect(qrBox?.textContent).toContain('การจับคู่รอบที่ 2');
    expect(qrBox?.querySelector('img')?.getAttribute('src')).toContain('data:image/png;base64');
  });
});

describe('SwissRound QR sharing & Board Page', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('encodes and decodes Thai board snapshots losslessly', () => {
    const players: Player[] = [
      { id: 'p1', name: 'กิตติ', seed: 1, dropped: false },
      { id: 'p2', name: 'ณัฐพล', seed: 2, dropped: false },
      { id: 'p3', name: 'ปวีณา', seed: 3, dropped: false }
    ];
    const round: SwissRoundData = {
      roundNumber: 1,
      durationMinutes: 40,
      status: 'completed',
      matches: [
        { id: 'r1-t1', tableNumber: 1, player1Id: 'p1', player2Id: 'p2', score1: 12, score2: 10, outcome: 'p1_win', isRematch: false },
        { id: 'r1-t2', tableNumber: 2, player1Id: 'p3', player2Id: null, score1: 1, score2: 0, outcome: 'bye', isRematch: false }
      ]
    };
    const standings = computeStandings(players, [round]);

    const encoded = encodeSwissBoardSnapshot({
      tournamentName: 'แข่งการ์ดชิงแชมป์',
      roundNumber: 1,
      totalRounds: 3,
      players,
      round,
      standings
    });
    const decoded = decodeSwissBoardSnapshot(encoded);

    expect(decoded).not.toBeNull();
    expect(decoded?.tournamentName).toBe('แข่งการ์ดชิงแชมป์');
    expect(decoded?.players.map(p => p.name)).toEqual(['กิตติ', 'ณัฐพล', 'ปวีณา']);
    expect(decoded?.round.matches[0]).toMatchObject({ tableNumber: 1, score1: 12, score2: 10, outcome: 'p1_win' });
    expect(decoded?.round.matches[1].player2Id).toBeNull();
    expect(decoded?.standings[0].matchPoints).toBe(3);
  });

  it('generates QR code on SwissRoundPage before user guide and persists qrShare state', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(SwissRoundPage);
    const comp = fixture.componentInstance as any;
    fixture.detectChanges();
    comp.enterGuestMode();
    fixture.detectChanges();

    comp.bulkInput.set('กิตติ\nณัฐพล\nปวีณา\nสมชาย');
    comp.addBulkPlayers();
    comp.shuffleRound1.set(false);
    comp.startTournament();
    fixture.detectChanges();

    await comp.generateRoundQrCode();
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    const workspace = host.querySelector('.sr-workspace');
    const qrCard = host.querySelector('.sr-workspace .qr-share-card');
    const guide = host.querySelector('.json-guide');

    expect(qrCard).not.toBeNull();
    expect(workspace).not.toBeNull();
    expect(guide).not.toBeNull();
    expect(workspace!.compareDocumentPosition(guide!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const img = qrCard!.querySelector('img') as HTMLImageElement | null;
    expect(img?.src).toContain('data:image/png;base64');

    const persisted = readSwissState(comp.sessionId());
    expect(persisted?.qrShare?.roundNumber).toBe(1);
    expect(persisted?.qrShare?.url).toContain(`session=${comp.sessionId()}`);

    expect(guide!.querySelectorAll('.guide-card').length).toBe(6);
    expect(guide!.textContent).toContain('QR Code');
    expect(guide!.textContent).toContain('Min 1 – Max 20');
    expect(guide!.textContent).toContain('Final Podium');

    // Finishing the tournament hides the Pairings QR code on Tournament Complete
    comp.updateTotalRounds(1);
    const r1m = comp.currentRound()!.matches;
    comp.setMatchOutcome(1, r1m[0].id, 'p1_win');
    comp.setMatchOutcome(1, r1m[1].id, 'p1_win');
    comp.advanceOrFinishRound();
    fixture.detectChanges();

    expect(comp.phase()).toBe('summary');
    expect(comp.qrShare()).toBeNull();
    expect(host.querySelector('.sr-workspace .qr-share-card')).toBeNull();
  });

  it('renders session pairings & standings from snapshot and filters both by player name', () => {
    const players: Player[] = [
      { id: 'p1', name: 'กิตติ', seed: 1, dropped: false },
      { id: 'p2', name: 'ณัฐพล', seed: 2, dropped: false },
      { id: 'p3', name: 'ปวีณา', seed: 3, dropped: false },
      { id: 'p4', name: 'สมชาย', seed: 4, dropped: false }
    ];
    const round: SwissRoundData = {
      roundNumber: 2,
      durationMinutes: 45,
      status: 'running',
      matches: [
        { id: 'r2-t1', tableNumber: 1, player1Id: 'p1', player2Id: 'p3', score1: 12, score2: 8, outcome: 'p1_win', isRematch: false },
        { id: 'r2-t2', tableNumber: 2, player1Id: 'p2', player2Id: 'p4', score1: null, score2: null, outcome: 'pending', isRematch: false }
      ]
    };
    const standings = computeStandings(players, [round]);
    const encoded = encodeSwissBoardSnapshot({
      tournamentName: 'SHIRO Board Test',
      roundNumber: 2,
      totalRounds: 3,
      players,
      round,
      standings
    });

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({
                session: 'mobile99',
                round: '2',
                d: encoded
              })
            }
          }
        }
      ]
    });
    const i18n = TestBed.inject(I18nService);
    i18n.setLanguage('th');

    const fixture = TestBed.createComponent(SwissRoundBoardPage);
    fixture.detectChanges();
    const comp = fixture.componentInstance as any;
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('.head-card h1')?.textContent).toContain('SHIRO Board Test');
    expect(host.querySelector('.head-card .btn-refresh')).toBeNull();
    expect(host.querySelector('.pairings-tab-card .btn-refresh')).not.toBeNull();
    expect(host.querySelector('.timer-status-card .clock-value')?.textContent?.trim()).toBe('45:00');
    expect(host.querySelector('.timer-status-card .board-status-pill')?.textContent?.trim()).toBeTruthy();

    expect(host.querySelectorAll('.pairings-table thead th').length).toBe(5);
    expect(host.querySelectorAll('.pairings-table tbody tr').length).toBe(2);
    expect(host.querySelector('.round-banner-badge')?.textContent).toContain('รอบที่ 2 จาก 3 รอบ');
    expect(host.textContent).toContain('โต๊ะ 1');
    expect(host.textContent).toContain('ปวีณา');

    // Filter by opponent name 'สมชาย' -> shows Table 2 (ณัฐพล vs สมชาย) in Tab 1 and สมชาย's row in Tab 2
    comp.playerFilter.set('สมชาย');
    fixture.detectChanges();

    const filteredPairings = host.querySelectorAll('.pairings-table tbody tr');
    expect(filteredPairings.length).toBe(1);
    expect(filteredPairings[0].textContent).toContain('โต๊ะ 2');
    expect(filteredPairings[0].textContent).toContain('ณัฐพล');
    expect(filteredPairings[0].textContent).toContain('สมชาย');

    // Click View button on Table 2 -> opens Match Details Modal cleanly
    (filteredPairings[0].querySelector('.btn-inspect') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(host.querySelector('.board-modal')?.textContent).toContain('โต๊ะ 2');
    (host.querySelector('.board-modal .modal-close-x') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(host.querySelector('.board-modal')).toBeNull();

    // Switch to Tab 2 (Standings)
    const tabBtns = host.querySelectorAll('.tab-switcher .tab-btn');
    (tabBtns[1] as HTMLButtonElement).click();
    fixture.detectChanges();

    const filteredRows = host.querySelectorAll('.standings-table tbody tr');
    expect(filteredRows.length).toBe(1);
    expect(filteredRows[0].textContent).toContain('สมชาย');
    expect(filteredRows[0].textContent).toContain('#');
  });

  it('requires login for Advanced Setup and allows logged-in organizers to approve QR player registrations', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([])]
    });
    const i18n = TestBed.inject(I18nService);
    i18n.setLanguage('th');

    // Case 1: Guest -> Advanced Setup block is not rendered at all
    const guestFixture = TestBed.createComponent(SwissRoundPage);
    guestFixture.detectChanges();
    guestFixture.componentInstance.enterGuestMode();
    guestFixture.detectChanges();
    (guestFixture.componentInstance as any).showAdvancedSetup.set(true);
    guestFixture.detectChanges();
    expect(guestFixture.nativeElement.querySelector('.advanced-setup-block')).toBeNull();
    expect(guestFixture.nativeElement.querySelector('.sr-workspace')?.textContent).not.toContain('ตั้งค่าขั้นสูง');
    expect(guestFixture.nativeElement.querySelector('#sr-payment-qr')).toBeNull();
    guestFixture.destroy();

    // Case 2: Logged-in organizer configures Advanced Setup & approves QR registration in Step 2
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    });
    TestBed.inject(I18nService).setLanguage('th');
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SwissRoundPage);
    const comp = fixture.componentInstance as any;
    fixture.detectChanges();

    http.expectOne('/api/auth/me').flush({
      authenticated: true,
      user: {
        id: 3,
        username: 'adv_org',
        email: 'adv@gmail.com',
        displayName: 'Adv Organizer',
        createdAt: '2027-01-02T12:00:00Z'
      }
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('button.entry-card-organizer') as HTMLButtonElement).click();
    http.expectOne('/api/swiss/tournaments').flush([]);
    fixture.detectChanges();

    const sid = comp.sessionId();
    comp.showAdvancedSetup.set(true);
    comp.toggleAllowSelfReport(true);
    const putReport = http.expectOne(`/api/swiss/tournaments/session/${sid}`);
    expect(putReport.request.body.allowSelfReport).toBe(true);
    putReport.flush({
      id: 401,
      sessionCode: sid,
      ...putReport.request.body,
      currentRoundNumber: 0,
      createdAt: '2027-01-02T16:00:00Z',
      updatedAt: '2027-01-02T16:00:00Z'
    });

    comp.toggleAllowSelfRegister(true);
    const putRegister = http.expectOne(`/api/swiss/tournaments/session/${sid}`);
    expect(putRegister.request.body.allowSelfRegister).toBe(true);
    putRegister.flush({
      id: 401,
      sessionCode: sid,
      ...putRegister.request.body,
      currentRoundNumber: 0,
      createdAt: '2027-01-02T16:00:00Z',
      updatedAt: '2027-01-02T16:01:00Z'
    });

    const regSample = [
      {
        id: 501,
        playerName: 'Nana QR',
        playerNote: 'Team Star',
        paymentSlipImage: 'data:image/png;base64,iVBORw0KGgo=',
        status: 'pending',
        createdAt: '2027-01-02T16:02:00Z',
        reviewedAt: null
      }
    ];
    http.expectOne(`/api/swiss/tournaments/session/${sid}/registrations`).flush(regSample);
    await fixture.whenStable();
    fixture.detectChanges();
    const step1Cards = fixture.nativeElement.querySelectorAll('.sr-workspace .sr-card');
    expect(step1Cards.length).toBe(1);
    const minsEl = step1Cards[0].querySelector('#sr-mins')!;
    const advEl = step1Cards[0].querySelector('.advanced-setup-block')!;
    expect(advEl).not.toBeNull();
    expect(minsEl.compareDocumentPosition(advEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('QR Code สำหรับผู้เล่นสแกนสมัครเข้าแข่งขัน');
    expect((fixture.nativeElement.querySelector('#sr-payment-qr') as HTMLInputElement).hidden).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('เลือกรูปภาพ QR ชำระเงิน');
    expect(step1Cards[0].querySelector('.qr-share-actions')?.textContent).toContain('ดาวน์โหลดรูป QR');
    expect(step1Cards[0].querySelector('.qr-share-actions')?.textContent).toContain('Copy URL แชร์ SNS');

    // Move to Step 2 and review pending QR registrations
    comp.goToSetupStep(2);
    http.expectOne(`/api/swiss/tournaments/session/${sid}/registrations`).flush(regSample);
    await fixture.whenStable();
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.reg-qr-links')?.textContent).toContain('ดาวน์โหลดรูป QR');
    expect(host.querySelector('.reg-qr-links')?.textContent).toContain('Copy URL แชร์ SNS');
    expect(host.querySelector('.reg-table')?.textContent).toContain('Nana QR');
    expect(host.querySelector('.reg-table')?.textContent).toContain('Team Star');

    // Approve Nana QR -> adds to players roster
    const approveBtn = Array.from(host.querySelectorAll('.reg-table button')).find(btn =>
      btn.textContent?.includes('อนุมัติเข้าแข่ง')
    ) as HTMLButtonElement;
    approveBtn.click();

    const reviewReq = http.expectOne(`/api/swiss/tournaments/session/${sid}/registrations/501/review`);
    expect(reviewReq.request.method).toBe('POST');
    expect(reviewReq.request.body.action).toBe('approve');
    reviewReq.flush({
      registration: { ...regSample[0], status: 'approved', reviewedAt: '2027-01-02T16:03:00Z' },
      tournament: {
        id: 401,
        sessionCode: sid,
        tournamentName: 'SHIRO SEKAI Swiss Cup',
        phase: 'setup',
        totalRounds: 3,
        currentRoundNumber: 0,
        roundMinutes: 45,
        shuffleRound1: true,
        activeTab: 'current',
        remainingSeconds: 2700,
        timerRunning: false,
        deadlineMs: null,
        soundAlert: true,
        championName: null,
        allowSelfReport: true,
        allowSelfRegister: true,
        paymentQrImage: null,
        players: [{ id: 'p1', name: 'Nana QR', note: 'Team Star', seed: 1, dropped: false }],
        rounds: [],
        createdAt: '2027-01-02T16:00:00Z',
        updatedAt: '2027-01-02T16:03:00Z'
      }
    });
    fixture.detectChanges();

    const regCardEl = host.querySelector('.reg-card')!;
    const rosterCardEl = host.querySelector('.roster-card')!;
    expect(regCardEl.compareDocumentPosition(rosterCardEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(comp.players().map((p: Player) => p.name)).toContain('Nana QR');
    expect(host.querySelector('.roster-table')?.textContent).toContain('Nana QR');
    expect(host.querySelector('.roster-table')?.textContent).toContain('Team Star');

    // Delete player from table
    const delBtn = host.querySelector('button[aria-label="delete-Nana QR"]') as HTMLButtonElement;
    delBtn.click();
    fixture.detectChanges();
    expect(comp.players()).toEqual([]);
    expect(host.querySelector('.roster-empty')?.textContent).toContain('ยังไม่มีผู้เข้าแข่งขัน');
    http.verify();
  });

  it('submits player registration with payment slip on SwissRoundRegisterPage', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ session: 'adv2027a' }) } }
        }
      ]
    });
    TestBed.inject(I18nService).setLanguage('th');
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SwissRoundRegisterPage);
    const comp = fixture.componentInstance as any;
    fixture.detectChanges();

    http.expectOne('/api/swiss/public/tournaments/adv2027a/registration-info').flush({
      sessionCode: 'adv2027a',
      tournamentName: 'SHIRO Cup Online',
      phase: 'setup',
      allowSelfRegister: true,
      hasPaymentQr: true,
      paymentQrImage: 'data:image/png;base64,iVBORw0KGgo=',
      currentPlayerCount: 3
    });
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).toContain('SHIRO Cup Online');
    expect(host.querySelector('.pay-qr-frame img')?.getAttribute('src')).toContain('data:image/png;base64');
    expect((host.querySelector('#pub-payment-slip') as HTMLInputElement).hidden).toBe(true);
    expect(host.textContent).toContain('เลือกรูปภาพหลักฐานการจ่ายเงิน');

    // Requires payment slip when paymentQr is present
    comp.playerName.set('Sakura');
    comp.playerNote.set('Mint Deck');
    comp.onSubmit();
    fixture.detectChanges();
    expect(host.querySelector('.sr-alert')?.textContent).toContain('หลักฐานการจ่ายเงิน');

    // Provide slip -> sends POST and displays confirmation
    comp.paymentSlipImage.set('data:image/png;base64,iVBORw0KGgo=');
    comp.onSubmit();
    const postReq = http.expectOne('/api/swiss/public/tournaments/adv2027a/registrations');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual({
      playerName: 'Sakura',
      playerNote: 'Mint Deck',
      paymentSlipImage: 'data:image/png;base64,iVBORw0KGgo='
    });
    postReq.flush({
      id: 601,
      playerName: 'Sakura',
      playerNote: 'Mint Deck',
      paymentSlipImage: 'data:image/png;base64,iVBORw0KGgo=',
      status: 'pending',
      createdAt: '2027-01-02T16:10:00Z',
      reviewedAt: null
    });
    fixture.detectChanges();

    expect(host.querySelector('.success-box')?.textContent).toContain('ส่งข้อมูลสมัครเข้าแข่งขันเรียบร้อย');
    expect(host.querySelector('.success-box')?.textContent).toContain('Sakura');
    http.verify();
  });

  it('allows player score self-reporting on SwissRoundBoardPage when enabled by organizer', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ session: 'adv2027a', round: '1' }) } }
        }
      ]
    });
    TestBed.inject(I18nService).setLanguage('th');
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SwissRoundBoardPage);
    const comp = fixture.componentInstance as any;
    fixture.detectChanges();

    const players: Player[] = makePlayers(2);
    const futureDeadline = Date.now() + 1800_000;
    http.expectOne('/api/swiss/public/tournaments/adv2027a/board').flush({
      sessionCode: 'adv2027a',
      tournamentName: 'Self Report Cup',
      phase: 'active',
      totalRounds: 3,
      currentRoundNumber: 1,
      allowSelfReport: true,
      roundMinutes: 45,
      remainingSeconds: 1800,
      timerRunning: true,
      deadlineMs: futureDeadline,
      players,
      rounds: [
        {
          roundNumber: 1,
          durationMinutes: 45,
          status: 'running',
          matches: [
            { id: 'r1-t1', tableNumber: 1, player1Id: 'p1', player2Id: 'p2', score1: null, score2: null, outcome: 'pending', isRematch: false }
          ]
        }
      ],
      updatedAt: '2027-01-02T16:20:00Z'
    });
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.timer-status-card')?.classList.contains('is-running')).toBe(true);
    expect(host.querySelector('.board-status-pill')?.textContent).toContain('กำลังแข่งขัน');
    expect(host.querySelector('.board-modal')).toBeNull();

    // Open match detail & self-report modal from table row button
    const inspectBtn = host.querySelector('.pairings-table .btn-inspect.can-report') as HTMLButtonElement;
    expect(inspectBtn).not.toBeNull();
    inspectBtn.click();
    fixture.detectChanges();
    expect(host.querySelector('.board-modal .self-report-box')).not.toBeNull();
    expect(host.querySelector('.board-modal .sr-quick-row')?.textContent).toContain('ผู้เล่นชนะ');
    expect(host.querySelector('.board-modal .sr-quick-row')?.textContent).toContain('คู่แข่งชนะ');

    TestBed.inject(I18nService).setLanguage('en');
    fixture.detectChanges();
    expect(host.querySelector('.board-modal .sr-quick-row')?.textContent).toContain('Player win');
    expect(host.querySelector('.board-modal .sr-quick-row')?.textContent).toContain('Opponent Win');

    TestBed.inject(I18nService).setLanguage('th');
    fixture.detectChanges();

    comp.updateDraftScore('r1-t1', 1, 12);
    comp.updateDraftScore('r1-t1', 2, 9);
    fixture.detectChanges();

    (host.querySelector('.board-modal .btn-submit-score') as HTMLButtonElement).click();
    const reportReq = http.expectOne('/api/swiss/public/tournaments/adv2027a/rounds/1/matches/r1-t1/report');
    expect(reportReq.request.method).toBe('POST');
    expect(reportReq.request.body).toEqual({ score1: 12, score2: 9, outcome: 'p1_win' });
    reportReq.flush({
      sessionCode: 'adv2027a',
      tournamentName: 'Self Report Cup',
      phase: 'active',
      totalRounds: 3,
      currentRoundNumber: 1,
      allowSelfReport: true,
      roundMinutes: 45,
      remainingSeconds: 1790,
      timerRunning: true,
      deadlineMs: futureDeadline,
      players,
      rounds: [
        {
          roundNumber: 1,
          durationMinutes: 45,
          status: 'running',
          matches: [
            { id: 'r1-t1', tableNumber: 1, player1Id: 'p1', player2Id: 'p2', score1: 12, score2: 9, outcome: 'p1_win', isRematch: false }
          ]
        }
      ],
      updatedAt: '2027-01-02T16:21:00Z'
    });
    fixture.detectChanges();

    expect(host.querySelector('.board-modal')).toBeNull();
    expect(host.querySelector('.pairings-table tbody tr')?.textContent).toContain('12 ต่อ 9');
    expect(host.querySelector('.pairings-table tbody tr')?.textContent).toContain('บันทึกผลแล้ว');

    // Switch to Standings tab and verify updated points
    const tabBtns = host.querySelectorAll('.tab-switcher .tab-btn');
    (tabBtns[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(host.querySelector('.standings-table tbody tr')?.textContent).toContain('3');
    http.verify();
  });

  it('uses a single reusable QR code across all rounds when logged in and jumps board to latest round', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    });
    TestBed.inject(I18nService).setLanguage('th');
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SwissRoundPage);
    const comp = fixture.componentInstance as any;
    fixture.detectChanges();

    http.expectOne('/api/auth/me').flush({
      authenticated: true,
      user: {
        id: 11,
        username: 'qr_org',
        email: 'qr@gmail.com',
        displayName: 'QR Organizer',
        createdAt: '2027-01-02T12:00:00Z'
      }
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('button.entry-card-organizer') as HTMLButtonElement).click();
    http.expectOne('/api/swiss/tournaments').flush([]);
    fixture.detectChanges();

    comp.updateTotalRounds(3);
    comp.shuffleRound1.set(false);
    comp.bulkInput.set('P1\nP2\nP3\nP4');
    comp.addBulkPlayers();
    comp.startTournament();

    const sid = comp.sessionId();
    const baseDetail = (body: any) => ({
      id: 701,
      sessionCode: sid,
      ...body,
      currentRoundNumber: body.rounds.length,
      createdAt: '2027-01-02T17:00:00Z',
      updatedAt: '2027-01-02T17:01:00Z'
    });

    const putStart = http.expectOne(`/api/swiss/tournaments/session/${sid}`);
    putStart.flush(baseDetail(putStart.request.body));
    fixture.detectChanges();

    // Generate QR in Round 1 -> short multi-round URL with NO ?round= or &d=
    await comp.generateRoundQrCode();
    fixture.detectChanges();

    const r1Qr = comp.qrShare();
    expect(r1Qr).not.toBeNull();
    expect(r1Qr.url).toContain(`/tools/swiss-round/board?session=${sid}`);
    expect(r1Qr.url).not.toContain('round=');
    expect(r1Qr.url).not.toContain('d=');
    expect(fixture.nativeElement.textContent).toContain('ใช้ QR Code เดียวนี้สแกนได้ทุกรอบ');
    expect(fixture.nativeElement.querySelector('.qr-share-card .qr-share-actions')?.textContent).toContain('ดาวน์โหลดรูป QR');
    expect(fixture.nativeElement.querySelector('.qr-share-card .qr-share-actions')?.textContent).toContain('Copy URL แชร์ SNS');

    // Score Round 1 and advance to Round 2 -> SAME QR image & URL stay visible for Round 2!
    const r1Matches = comp.currentRound()!.matches;
    comp.setMatchOutcome(1, r1Matches[0].id, 'p1_win');
    http.expectOne(`/api/swiss/tournaments/session/${sid}`).flush(baseDetail({
      ...putStart.request.body,
      rounds: comp.rounds()
    }));
    comp.setMatchOutcome(1, r1Matches[1].id, 'p2_win');
    http.expectOne(`/api/swiss/tournaments/session/${sid}`).flush(baseDetail({
      ...putStart.request.body,
      rounds: comp.rounds()
    }));

    comp.advanceOrFinishRound();
    const putR2 = http.expectOne(`/api/swiss/tournaments/session/${sid}`);
    putR2.flush(baseDetail(putR2.request.body));
    fixture.detectChanges();

    expect(comp.currentRound()?.roundNumber).toBe(2);
    expect(comp.qrShare()).not.toBeNull();
    expect(comp.qrShare().url).toBe(r1Qr.url);
    expect(comp.qrShare().dataUrl).toBe(r1Qr.dataUrl);
    expect(comp.qrShare().roundNumber).toBe(2);
    expect(fixture.nativeElement.querySelector('#sr-qr-title')?.textContent).toContain('การจับคู่รอบที่ 2');
    http.verify();

    // Opening the single QR URL (no ?round= param) on Board displays Round 2 automatically & jumps to Round 3 on refresh
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ session: sid }) } }
        }
      ]
    });
    TestBed.inject(I18nService).setLanguage('th');
    const boardHttp = TestBed.inject(HttpTestingController);
    const boardFixture = TestBed.createComponent(SwissRoundBoardPage);
    const boardComp = boardFixture.componentInstance as any;
    boardFixture.detectChanges();

    const pList = makePlayers(4);
    const r2Rounds: SwissRoundData[] = [
      {
        roundNumber: 1,
        durationMinutes: 45,
        status: 'completed',
        matches: [{ id: 'r1-t1', tableNumber: 1, player1Id: 'p1', player2Id: 'p2', score1: 1, score2: 0, outcome: 'p1_win', isRematch: false }]
      },
      {
        roundNumber: 2,
        durationMinutes: 45,
        status: 'running',
        matches: [{ id: 'r2-t1', tableNumber: 1, player1Id: 'p1', player2Id: 'p3', score1: null, score2: null, outcome: 'pending', isRematch: false }]
      }
    ];
    boardHttp.expectOne(`/api/swiss/public/tournaments/${sid}/board`).flush({
      sessionCode: sid,
      tournamentName: 'Multi-Round QR Cup',
      phase: 'active',
      totalRounds: 3,
      currentRoundNumber: 2,
      allowSelfReport: false,
      roundMinutes: 45,
      remainingSeconds: 2700,
      timerRunning: false,
      deadlineMs: null,
      players: pList,
      rounds: r2Rounds,
      updatedAt: '2027-01-02T17:10:00Z'
    });
    boardFixture.detectChanges();
    expect(boardComp.activeRound()?.roundNumber).toBe(2);

    // User peeks at R1, then organizer starts R3 and user clicks Refresh -> jumps straight to R3!
    boardComp.selectedRoundNumber.set(1);
    boardFixture.detectChanges();
    expect(boardComp.activeRound()?.roundNumber).toBe(1);

    boardComp.refreshRemoteBoard();
    boardHttp.expectOne(`/api/swiss/public/tournaments/${sid}/board`).flush({
      sessionCode: sid,
      tournamentName: 'Multi-Round QR Cup',
      phase: 'active',
      totalRounds: 3,
      currentRoundNumber: 3,
      allowSelfReport: false,
      roundMinutes: 45,
      remainingSeconds: 2700,
      timerRunning: false,
      deadlineMs: null,
      players: pList,
      rounds: [
        ...r2Rounds,
        {
          roundNumber: 3,
          durationMinutes: 45,
          status: 'paired',
          matches: [{ id: 'r3-t1', tableNumber: 1, player1Id: 'p1', player2Id: 'p4', score1: null, score2: null, outcome: 'pending', isRematch: false }]
        }
      ],
      updatedAt: '2027-01-02T17:20:00Z'
    });
    boardFixture.detectChanges();
    expect(boardComp.activeRound()?.roundNumber).toBe(3);
    boardHttp.verify();
  });

  it('awards immediate BYE win to opponent when dropping a player in an active pending match', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(I18nService).setLanguage('th');
    const fixture = TestBed.createComponent(SwissRoundPage);
    const comp = fixture.componentInstance as any;
    fixture.detectChanges();
    comp.enterGuestMode();
    fixture.detectChanges();

    comp.shuffleRound1.set(false);
    comp.bulkInput.set('Alpha\nBeta\nGamma\nDelta');
    comp.addBulkPlayers();
    comp.startTournament();
    fixture.detectChanges();

    // Table 1: Alpha vs Gamma (drop Alpha -> Gamma wins by BYE immediately)
    // Table 2: Beta vs Delta (record result first, then drop Delta -> completed match unchanged)
    const r1Matches = comp.currentRound()!.matches;
    const t1 = r1Matches[0];
    const t2 = r1Matches[1];
    const alpha = comp.players().find((p: Player) => p.id === t1.player1Id)!;
    const gammaId = t1.player2Id!;

    comp.toggleDropPlayer(alpha);
    fixture.detectChanges();

    const updatedT1 = comp.currentRound()!.matches[0];
    expect(updatedT1.player1Id).toBe(gammaId);
    expect(updatedT1.player2Id).toBeNull();
    expect(updatedT1.outcome).toBe('bye');
    expect(comp.standingsByPlayer().get(gammaId)?.matchPoints).toBe(3);
    expect(fixture.nativeElement.textContent).toContain('ชนะบาย BYE (+3 คะแนน)');

    // Complete Table 2 then drop Delta -> Table 2 outcome stays p1_win
    comp.setMatchOutcome(1, t2.id, 'p1_win');
    const delta = comp.players().find((p: Player) => p.id === t2.player2Id)!;
    comp.toggleDropPlayer(delta);
    fixture.detectChanges();

    const updatedT2 = comp.currentRound()!.matches[1];
    expect(updatedT2.outcome).toBe('p1_win');
    expect(updatedT2.player2Id).toBe(delta.id);
    expect(comp.pendingMatchCount()).toBe(0);
  });

  it('shows Final Podium tab with top 3 winners on SwissRoundBoardPage when tournament is complete', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ session: 'podium27' }) } }
        }
      ]
    });
    TestBed.inject(I18nService).setLanguage('th');
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(SwissRoundBoardPage);
    const comp = fixture.componentInstance as any;
    fixture.detectChanges();

    const players: Player[] = makePlayers(4);
    const rounds: SwissRoundData[] = [
      {
        roundNumber: 1,
        durationMinutes: 45,
        status: 'completed',
        matches: [
          { id: 'r1-t1', tableNumber: 1, player1Id: 'p1', player2Id: 'p2', score1: 3, score2: 0, outcome: 'p1_win', isRematch: false },
          { id: 'r1-t2', tableNumber: 2, player1Id: 'p3', player2Id: 'p4', score1: 1, score2: 1, outcome: 'draw', isRematch: false }
        ]
      }
    ];

    // Active phase: Final Podium tab is hidden
    http.expectOne('/api/swiss/public/tournaments/podium27/board').flush({
      sessionCode: 'podium27',
      tournamentName: 'Podium Test Cup',
      phase: 'active',
      totalRounds: 1,
      currentRoundNumber: 1,
      allowSelfReport: false,
      roundMinutes: 45,
      remainingSeconds: 0,
      timerRunning: false,
      deadlineMs: null,
      players,
      rounds,
      updatedAt: '2027-01-02T23:25:00Z'
    });
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelectorAll('.tab-switcher .tab-btn').length).toBe(2);
    expect(host.querySelector('.tab-switcher')?.textContent).not.toContain('Final Podium');

    // Finish tournament and refresh -> Frame 2 shows 'จบการแข่งขันทั้งรายการ' & Tab 3 'Final Podium' appears
    comp.refreshBoard();
    http.expectOne('/api/swiss/public/tournaments/podium27/board').flush({
      sessionCode: 'podium27',
      tournamentName: 'Podium Test Cup',
      phase: 'summary',
      totalRounds: 1,
      currentRoundNumber: 1,
      allowSelfReport: false,
      roundMinutes: 45,
      remainingSeconds: 0,
      timerRunning: false,
      deadlineMs: null,
      players,
      rounds,
      updatedAt: '2027-01-02T23:26:00Z'
    });
    fixture.detectChanges();

    expect(host.querySelector('.board-status-pill')?.textContent).toContain('จบการแข่งขันทั้งรายการ');
    const tabs = host.querySelectorAll('.tab-switcher .tab-btn');
    expect(tabs.length).toBe(3);
    expect(tabs[2].textContent).toContain('Final Podium');

    (tabs[2] as HTMLButtonElement).click();
    fixture.detectChanges();

    const podiumCard = host.querySelector('.podium-tab-card');
    expect(podiumCard).not.toBeNull();
    expect(podiumCard?.querySelector('h2')?.textContent).toContain('Final Podium');
    expect(podiumCard?.querySelectorAll('.podium-card').length).toBe(3);
    expect(podiumCard?.querySelector('.podium-card.place-1')?.textContent).toContain(players[0].name);
    expect(podiumCard?.querySelector('.podium-card.place-2')?.textContent).toContain(players[2].name);
    expect(podiumCard?.querySelector('.podium-card.place-3')?.textContent).toContain(players[3].name);
    expect(podiumCard?.querySelector('.podium-card.place-1')?.textContent).toContain('3 คะแนน');
    expect(podiumCard?.querySelector('.podium-card.place-1')?.textContent).toContain('1-0-0');
    http.verify();
  });
});
