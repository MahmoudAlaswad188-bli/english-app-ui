import { DOCUMENT, Injectable, inject } from '@angular/core';
import { PreferredAccent } from '../models/enums';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root',
})
export class SpeechService {
  private readonly document = inject(DOCUMENT);
  private readonly authService = inject(AuthService);

  get isSupported(): boolean {
    const win = this.document.defaultView;
    return Boolean(
      win &&
        'speechSynthesis' in win &&
        typeof win.speechSynthesis?.speak === 'function' &&
        typeof SpeechSynthesisUtterance !== 'undefined',
    );
  }

  speak(text: string, accent?: PreferredAccent): boolean {
    const trimmed = text.trim();
    const win = this.document.defaultView;
    if (!trimmed || !win || !this.isSupported) {
      return false;
    }

    const targetLang: PreferredAccent =
      accent ?? this.authService.user()?.preferredAccent ?? 'en-GB';

    try {
      win.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(trimmed);
      utterance.lang = targetLang;
      utterance.rate = 0.95;

      const voice = this.findMatchingVoice(win.speechSynthesis, targetLang);
      if (voice) {
        utterance.voice = voice;
      }

      win.speechSynthesis.speak(utterance);
      return true;
    } catch {
      return false;
    }
  }

  stop(): void {
    const win = this.document.defaultView;
    if (!win || !this.isSupported) {
      return;
    }
    try {
      win.speechSynthesis.cancel();
    } catch {
      // تجاهل أي استثناء عارض من واجهة المتصفح
    }
  }

  private findMatchingVoice(
    synth: SpeechSynthesis,
    targetLang: PreferredAccent,
  ): SpeechSynthesisVoice | null {
    if (typeof synth.getVoices !== 'function') {
      return null;
    }

    const voices = synth.getVoices();
    if (!voices.length) {
      return null;
    }

    const normalizedTarget = targetLang.toLowerCase().replace('_', '-');
    const exact = voices.find(
      (v) => v.lang.toLowerCase().replace('_', '-') === normalizedTarget,
    );
    if (exact) {
      return exact;
    }

    return (
      voices.find((v) => v.lang.toLowerCase().startsWith('en')) ?? null
    );
  }
}