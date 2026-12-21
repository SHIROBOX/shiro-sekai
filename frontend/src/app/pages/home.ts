import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogStore } from '../core/catalog.store';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  template: `
    <header class="tool-head">
      <h1>เครื่องมือสำหรับนักพัฒนา</h1>
      <p>รวมเครื่องมือที่ใช้บ่อยไว้ที่เดียว ทุกอย่างประมวลผลในเบราว์เซอร์ ข้อมูลที่ป้อนจะไม่ถูกส่งไปไหน เว้นแต่คุณกดบันทึก</p>
    </header>

    @switch (catalog.status()) {
      @case ('loading') { <p class="state">กำลังโหลดรายการเครื่องมือ...</p> }
      @case ('error') {
        <div class="state">
          <p><strong>โหลดรายการเครื่องมือไม่ได้</strong> ตรวจสอบว่า backend รันอยู่ที่พอร์ต 8080 และ PostgreSQL เริ่มทำงานแล้ว</p>
          <button type="button" class="btn" (click)="catalog.load()">ลองอีกครั้ง</button>
        </div>
      }
      @case ('ready') {
        @for (group of catalog.groups(); track group.name) {
          <section>
            <h2>{{ group.name }}</h2>
            <ul class="index">
              @for (tool of group.tools; track tool.slug) {
                <li>
                  <a [routerLink]="['/tools', tool.slug]">
                    <span class="name">{{ tool.name }}</span>
                    <span class="desc">{{ tool.description }}</span>
                  </a>
                </li>
              }
            </ul>
          </section>
        }
      }
    }
  `,
  styles: `
    section { margin-top: 2rem; }
    h2 { margin: 0 0 0.5rem; }
    .index { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--line); }
    .index li { border-bottom: 1px solid var(--line); }
    .index a {
      display: grid;
      grid-template-columns: minmax(10rem, 15rem) 1fr;
      gap: 1rem;
      padding: 0.875rem 0.25rem;
      color: var(--ink);
      text-decoration: none;
    }
    .index a:hover { background: var(--wash); }
    .name { font-weight: 600; color: var(--ai); }
    .desc { color: var(--ink-soft); }
    @media (max-width: 600px) { .index a { grid-template-columns: 1fr; gap: 0.125rem; } }
  `
})
export class HomePage {
  protected readonly catalog = inject(CatalogStore);
}
