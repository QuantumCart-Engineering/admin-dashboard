import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  Output,
  inject,
} from '@angular/core';
import { toneClass, type Tone } from '../../../core/utils/status';

export interface StatusSelectOption {
  value: string;
  label: string;
  tone?: Tone;
  hint?: string;
  danger?: boolean;
}

@Component({
  selector: 'app-status-select',
  standalone: true,
  templateUrl: './status-select.html',
  styleUrl: './status-select.css',
})
export class StatusSelect {
  @Input({ required: true }) label = '';
  @Input({ required: true }) currentLabel = '';
  @Input() currentTone: Tone = 'neutral';
  @Input() options: StatusSelectOption[] = [];
  @Input() selected = '';
  @Input() placeholder = 'Select next status';
  @Input() disabled = false;
  @Output() selectedChange = new EventEmitter<string>();

  readonly toneClass = toneClass;

  open = false;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  get selectedOption(): StatusSelectOption | undefined {
    return this.options.find((option) => option.value === this.selected);
  }

  toggle(): void {
    if (this.disabled) {
      return;
    }

    this.open = !this.open;
  }

  choose(option: StatusSelectOption): void {
    if (this.disabled) {
      return;
    }

    this.selectedChange.emit(option.value);
    this.open = false;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.open) {
      return;
    }

    const target = event.target;

    if (target instanceof Node && !this.host.nativeElement.contains(target)) {
      this.open = false;
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.open = false;
  }
}
