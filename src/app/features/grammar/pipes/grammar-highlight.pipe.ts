import { Pipe, PipeTransform } from '@angular/core';

export interface GrammarHighlightSegment {
  readonly text: string;
  readonly highlighted: boolean;
}

const REGEX_SPECIAL_CHARS = /[.*+?^${}()|[\]\\]/g;

/**
 * يُقسّم الجملة إلى مقاطع نصية آمنة لتمييز التركيب النحوي بوسم <mark> عبر @for
 * دون الحاجة لاستخدام [innerHTML] أو تعطيل حماية XSS
 */
@Pipe({
  name: 'grammarHighlight',
})
export class GrammarHighlightPipe implements PipeTransform {
  transform(
    sentence: string | null | undefined,
    highlightedStructure: string | null | undefined,
  ): readonly GrammarHighlightSegment[] {
    if (!sentence) {
      return [];
    }

    const target = highlightedStructure?.trim();
    if (!target) {
      return [{ text: sentence, highlighted: false }];
    }

    const escapedTarget = target.replace(REGEX_SPECIAL_CHARS, '\\$&');
    const pattern = new RegExp(escapedTarget, 'gi');

    const segments: GrammarHighlightSegment[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null = pattern.exec(sentence);

    while (match !== null) {
      const matchStart = match.index;
      const matchedText = match[0];

      if (matchStart > lastIndex) {
        segments.push({
          text: sentence.slice(lastIndex, matchStart),
          highlighted: false,
        });
      }

      segments.push({
        text: matchedText,
        highlighted: true,
      });

      lastIndex = matchStart + matchedText.length;
      match = pattern.exec(sentence);
    }

    if (lastIndex === 0) {
      return [{ text: sentence, highlighted: false }];
    }

    if (lastIndex < sentence.length) {
      segments.push({
        text: sentence.slice(lastIndex),
        highlighted: false,
      });
    }

    return segments;
  }
}