import { TestBed } from '@angular/core/testing';
import { ItemPicture } from './item-picture';

describe('ItemPicture', () => {
  it.each([
    ['book', 'menu_book'],
    ['vinyl', 'album'],
  ] as const)(
    'shows a %s as the placeholder of its shape: its icon and its title',
    (type, icon) => {
      const fixture = TestBed.createComponent(ItemPicture);
      fixture.componentRef.setInput('itemType', type);
      fixture.componentRef.setInput('title', 'Solaris');
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;

      expect(host.classList).toContain(type);
      expect(host.querySelector('mat-icon')?.getAttribute('fontIcon')).toBe(icon);
      expect(host.textContent).toContain('Solaris');
    },
  );
});
