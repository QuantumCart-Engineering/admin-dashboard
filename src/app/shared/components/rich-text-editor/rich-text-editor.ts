import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  forwardRef,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { sanitizeRichText } from '../../../core/utils/rich-text';

@Component({
  selector: 'app-rich-text-editor',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './rich-text-editor.html',
  styleUrl: './rich-text-editor.css',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => RichTextEditor),
      multi: true,
    },
  ],
})
export class RichTextEditor implements ControlValueAccessor, AfterViewInit {
  readonly label = input<string>('Description');
  readonly placeholder = input<string>('Describe the product...');
  readonly editor = viewChild<ElementRef<HTMLDivElement>>('editor');
  readonly disabled = signal(false);
  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};
  private pendingValue: string | null = null;

  writeValue(value: string | null): void {
    this.pendingValue = sanitizeRichText(value);
    this.applyPendingValue();
  }

  ngAfterViewInit(): void {
    this.applyPendingValue();
  }

  registerOnChange(fn: (value: string) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(isDisabled: boolean): void { this.disabled.set(isDisabled); }

  private applyPendingValue(): void {
    const el = this.editor()?.nativeElement;
    if (!el || this.pendingValue === null) return;
    if (el.innerHTML !== this.pendingValue) {
      el.innerHTML = this.pendingValue;
    }
  }

  exec(command: string, value?: string): void {
    if (this.disabled()) return;
    const el = this.editor()?.nativeElement;
    if (!el) return;
    el.focus();
    document.execCommand(command, false, value);
    this.emit();
  }

  onInput(): void { this.emit(); }
  onBlur(): void { this.onTouched(); }

  createLink(): void {
    if (this.disabled()) return;
    const url = prompt('Enter URL (https://...)');
    if (!url) return;
    const safe = /^(https?:\/\/|mailto:)/i.test(url) ? url : `https://${url}`;
    this.exec('createLink', safe);
  }

  setColor(type: 'foreColor' | 'hiliteColor', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.exec(type, value);
  }

  private emit(): void {
    const el = this.editor()?.nativeElement;
    if (!el) return;
    this.onChange(el.innerHTML);
  }
}
