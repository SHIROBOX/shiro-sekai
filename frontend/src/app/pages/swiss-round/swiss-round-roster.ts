import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18nService } from '../../core/i18n.service';
import { TranslatePipe } from '../../core/translate.pipe';
import type { Player } from './swiss-engine';

export interface PlayerUpdatePayload {
  id: string;
  name: string;
  note?: string;
}

@Component({
  selector: 'app-swiss-round-roster',
  imports: [FormsModule, TranslatePipe],
  templateUrl: './swiss-round-roster.html',
  styleUrl: './swiss-round-roster.scss',
})
export class SwissRoundRosterPanel {
  private readonly i18n = inject(I18nService);

  readonly players = input.required<Player[]>();
  readonly updatePlayer = output<PlayerUpdatePayload>();
  readonly removePlayer = output<string>();

  protected readonly editingPlayer = signal<Player | null>(null);
  protected readonly editName = signal('');
  protected readonly editNote = signal('');
  protected readonly editError = signal<string | null>(null);

  openEditModal(player: Player): void {
    this.editingPlayer.set(player);
    this.editName.set(player.name);
    this.editNote.set(player.note ?? '');
    this.editError.set(null);
  }

  closeEditModal(): void {
    this.editingPlayer.set(null);
    this.editError.set(null);
  }

  submitEdit(): void {
    const target = this.editingPlayer();
    if (!target) return;

    const trimmedName = this.editName().trim();
    if (!trimmedName) {
      this.editError.set(this.i18n.t('tools.swissRound.errEmptyPlayerName'));
      return;
    }

    const lower = trimmedName.toLowerCase();
    const duplicate = this.players().some(
      p => p.id !== target.id && p.name.trim().toLowerCase() === lower
    );
    if (duplicate) {
      this.editError.set(this.i18n.t('tools.swissRound.errDuplicatePlayer', { name: trimmedName }));
      return;
    }

    const trimmedNote = this.editNote().trim();
    this.updatePlayer.emit({
      id: target.id,
      name: trimmedName,
      note: trimmedNote || undefined
    });
    this.closeEditModal();
  }
}
