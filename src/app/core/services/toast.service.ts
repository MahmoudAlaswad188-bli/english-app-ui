import { DestroyRef, Injectable, inject, signal } from '@angular/core';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  readonly id: number;
  readonly text: string;
  readonly tone: ToastTone;
}

const DEFAULT_TOAST_DURATION_MS = 4500;

@Injectable({
  providedIn: 'root',
})
export class ToastService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private nextId = 1;

  private readonly _toasts = signal<readonly ToastMessage[]>([]);
  readonly toasts = this._toasts.asReadonly();

  constructor() {
    this.destroyRef.onDestroy(() => this.clear());
  }

  show(text: string, tone: ToastTone = 'info', durationMs = DEFAULT_TOAST_DURATION_MS): number {
    const id = this.nextId++;
    const toast: ToastMessage = { id, text, tone };

    // الإبقاء على آخر 4 إشعارات كحد أقصى لتفادي ازدحام الشاشة
    this._toasts.update((items) => [...items.slice(-3), toast]);

    if (durationMs > 0) {
      const handle = setTimeout(() => this.dismiss(id), durationMs);
      this.timers.set(id, handle);
    }

    return id;
  }

  success(text: string, durationMs = DEFAULT_TOAST_DURATION_MS): number {
    return this.show(text, 'success', durationMs);
  }

  error(text: string, durationMs = 6000): number {
    return this.show(text, 'error', durationMs);
  }

  warning(text: string, durationMs = 5500): number {
    return this.show(text, 'warning', durationMs);
  }

  info(text: string, durationMs = DEFAULT_TOAST_DURATION_MS): number {
    return this.show(text, 'info', durationMs);
  }

  dismiss(id: number): void {
    const handle = this.timers.get(id);
    if (handle !== undefined) {
      clearTimeout(handle);
      this.timers.delete(id);
    }
    this._toasts.update((items) => items.filter((item) => item.id !== id));
  }

  clear(): void {
    this.timers.forEach((handle) => clearTimeout(handle));
    this.timers.clear();
    this._toasts.set([]);
  }
}