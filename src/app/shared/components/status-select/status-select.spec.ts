import { ComponentFixture, TestBed } from '@angular/core/testing';
import { StatusSelect, type StatusSelectOption } from './status-select';

describe('StatusSelect', () => {
  let fixture: ComponentFixture<StatusSelect>;
  let component: StatusSelect;

  const options: StatusSelectOption[] = [
    { value: 'CONFIRMED', label: 'Confirmed', tone: 'success' },
    { value: 'CANCELLED', label: 'Cancelled', tone: 'neutral', danger: true },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StatusSelect],
    }).compileComponents();

    fixture = TestBed.createComponent(StatusSelect);
    component = fixture.componentInstance;
    component.label = 'Next order status';
    component.currentLabel = 'Pending payment';
    component.currentTone = 'warning';
    component.options = options;
    fixture.detectChanges();
  });

  it('shows the current status and all provided next options', () => {
    expect(fixture.nativeElement.querySelector('.status-select__menu')).toBeNull();

    component.toggle();
    fixture.detectChanges();
    console.log('DEBUG open', component.open, 'options', component.options, 'html', fixture.nativeElement.innerHTML);

    const menu = fixture.nativeElement.querySelector('.status-select__menu') as HTMLElement;
    const renderedOptions = fixture.nativeElement.querySelectorAll('.status-select__option');

    expect(menu.textContent).toContain('Current');
    expect(menu.textContent).toContain('Pending payment');
    expect(renderedOptions).toHaveLength(2);
    expect(menu.textContent).toContain('Confirmed');
    expect(menu.textContent).toContain('Cancelled');
  });

  it('emits the chosen status and closes the menu', () => {
    let emitted = '';
    component.selectedChange.subscribe((value) => (emitted = value));

    component.toggle();
    component.choose(options[1]);
    fixture.detectChanges();

    expect(emitted).toBe('CANCELLED');
    expect(component.open).toBe(false);
    expect(fixture.nativeElement.querySelector('.status-select__menu')).toBeNull();
  });

  it('shows the selected option on the trigger', () => {
    component.selected = 'CONFIRMED';
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.status-select__trigger').textContent).toContain(
      'Confirmed',
    );
    expect(
      fixture.nativeElement.querySelector('.status-select__trigger').textContent,
    ).not.toContain('Select next status');
  });

  it('does not open while disabled', () => {
    component.disabled = true;
    component.toggle();
    fixture.detectChanges();

    expect(component.open).toBe(false);
    expect(fixture.nativeElement.querySelector('.status-select__menu')).toBeNull();
  });
});
