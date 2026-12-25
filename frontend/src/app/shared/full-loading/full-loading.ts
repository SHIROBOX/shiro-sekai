import { Component } from '@angular/core';
import { TranslatePipe } from '../../core/translate.pipe';

@Component({
  selector: 'app-full-loading',
  imports: [TranslatePipe],
  templateUrl: './full-loading.html',
  styleUrl: './full-loading.scss'
})
export class FullLoading {}
