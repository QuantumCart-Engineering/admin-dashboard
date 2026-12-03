import {
  Component,
  DestroyRef,
  Input,
  OnChanges,
  SimpleChanges,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ProductImageApi } from '../../../core/api/product-image-api';
import type { ProductImage } from '../../../core/models/catalog';
import { ImageCacheService } from '../../../core/services/image-cache.service';
import { initials, productPlaceholder } from '../../../core/utils/placeholder';

@Component({
  selector: 'app-product-thumb',
  standalone: true,
  template: `
    @if (url() && !failed()) {
      <img class="thumb" [src]="url()!" [alt]="name" loading="lazy" (error)="failed.set(true)" />
    } @else {
      <span class="thumb-placeholder" [style.background]="placeholder" aria-hidden="true">
        {{ initials(name) }}
      </span>
    }
  `,
})
export class ProductThumb implements OnChanges {
  private readonly cache = inject(ImageCacheService);
  private readonly imageApi = inject(ProductImageApi);
  private readonly destroyRef = inject(DestroyRef);

  readonly url = signal<string | null>(null);
  readonly failed = signal(false);
  readonly initials = initials;

  @Input({ required: true }) productId = '';
  @Input() name = '';
  @Input() images: ProductImage[] | null = null;

  private requestToken = 0;

  get placeholder(): string {
    return productPlaceholder(this.productId || this.name);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['productId'] || changes['images']) {
      this.refresh();
    }
  }

  private refresh(): void {
    const token = ++this.requestToken;
    this.url.set(null);
    this.failed.set(false);

    if (this.images) {
      const primary = [...this.images].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))[0];
      this.url.set(primary?.url ? this.imageApi.resolveUrl(primary.url) : null);
      return;
    }

    if (!this.productId) {
      return;
    }

    this.cache
      .firstImage(this.productId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((resolved) => {
        if (token === this.requestToken) {
          this.url.set(resolved);
        }
      });
  }
}
