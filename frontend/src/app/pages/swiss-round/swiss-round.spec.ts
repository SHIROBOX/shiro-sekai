import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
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

  it('shows entry mode cards first, enters normal Swiss Round on guest choice, and runs a full 2-round tournament', () => {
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

    expect(host.querySelector('.session-pill')).toBeNull();
    const newSessionLink: HTMLAnchorElement | null = host.querySelector('a.btn-new-session');
    expect(newSessionLink?.getAttribute('href')).toBe('/tools/swiss-round');
    expect(newSessionLink?.getAttribute('target')).toBe('_blank');
    expect(newSessionLink?.textContent).toContain('สร้างรายการแข่งขันใหม่');
    expect(host.textContent).toContain('แข่งการ์ด 2 รายการพร้อมกัน');

    // Step 1 & 2: Configure 2 rounds, 30 min, and add 4 players
    comp.updateTotalRounds(2);
    comp.updateRoundMinutes(30);
    comp.shuffleRound1.set(false);
    comp.bulkInput.set('Alpha\nBeta\nGamma\nDelta');
    comp.addBulkPlayers();
    fixture.detectChanges();
    expect(comp.players().length).toBe(4);
    expect(host.textContent).toContain('จำนวนรอบแนะนำสำหรับ 4 คน: 2 รอบ');

    // Step 3: Start tournament -> Round 1 pairings generated
    comp.startTournament();
    fixture.detectChanges();
    expect(comp.phase()).toBe('active');
    expect(host.textContent).toContain('Swiss Round รอบที่ 1 / 2');
    expect(host.textContent).toContain('30:00');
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
    loggedFixture.detectChanges();

    expect(loggedHost.querySelector('.sr-workspace')).not.toBeNull();
    expect(loggedHost.querySelector('.session-bar')?.textContent).toContain('Shiro-chan');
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

    expect(host.querySelectorAll('.pairing-item').length).toBe(2);
    expect(host.querySelectorAll('.standings-table tbody tr').length).toBe(4);
    expect(host.textContent).toContain('โต๊ะ 1');
    expect(host.textContent).toContain('ปวีณา');

    // Filter by opponent name 'สมชาย' -> shows Table 2 (ณัฐพล vs สมชาย) + สมชาย's standings row
    comp.playerFilter.set('สมชาย');
    fixture.detectChanges();

    const filteredPairings = host.querySelectorAll('.pairing-item');
    expect(filteredPairings.length).toBe(1);
    expect(filteredPairings[0].textContent).toContain('โต๊ะ 2');
    expect(filteredPairings[0].textContent).toContain('ณัฐพล');
    expect(filteredPairings[0].textContent).toContain('สมชาย');

    const filteredRows = host.querySelectorAll('.standings-table tbody tr');
    expect(filteredRows.length).toBe(1);
    expect(filteredRows[0].textContent).toContain('สมชาย');
    expect(filteredRows[0].textContent).toContain('#');
  });
});
