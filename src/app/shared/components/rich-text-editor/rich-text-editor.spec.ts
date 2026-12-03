import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RichTextEditor } from './rich-text-editor';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, RichTextEditor],
  template: `<app-rich-text-editor [formControl]="control" />`,
})
class HostComponent {
  readonly control = new FormControl('<p>Hello <strong>world</strong></p>', { nonNullable: true });
}

describe('RichTextEditor', () => {
  const setup = () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const host = fixture.componentInstance;
    const editor = fixture.nativeElement.querySelector('.rte__editor') as HTMLDivElement;
    return { fixture, host, editor };
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
  });

  it('renders the current form value as rich HTML', () => {
    const { editor } = setup();

    expect(editor.innerHTML).toBe('<p>Hello <strong>world</strong></p>');
  });

  it('updates the form value when the editor content changes', () => {
    const { fixture, host, editor } = setup();

    editor.innerHTML = '<p>Updated <em>copy</em></p>';
    editor.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(host.control.value).toBe('<p>Updated <em>copy</em></p>');
  });

  it('applies values written after the view is created without truncating content', () => {
    const { fixture, host, editor } = setup();
    const longHtml = `<p>${'Long description '.repeat(200)}</p>`;

    host.control.setValue(longHtml);
    fixture.detectChanges();

    expect(editor.innerHTML).toBe(longHtml);
  });

  it('removes unsafe markup while keeping supported formatting', () => {
    const { fixture, host, editor } = setup();

    host.control.setValue(
      '<p onclick="alert(1)"><strong>Safe</strong><script>alert(1)</script></p>',
    );
    fixture.detectChanges();

    expect(editor.querySelector('strong')?.textContent).toBe('Safe');
    expect(editor.querySelector('script')).toBeNull();
    expect(editor.innerHTML).not.toContain('onclick');
  });
});
