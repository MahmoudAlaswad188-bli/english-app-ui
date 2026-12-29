import { UiSelectOption } from '../../shared/components/ui-select/ui-select.component';

// استخدام const object + union type يضمن قيماً رقمية مطابقة للباك إند وتوافقاً كاملاً مع TypeScript 6

export const UserRole = {
  User: 1,
  Admin: 2,
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

// يأتي role كنص في UserProfileDto وكرقم في AdminUserDto
export type UserRoleName = 'User' | 'Admin';

export const SourceType = {
  Book: 1,
  Novel: 2,
  Podcast: 3,
  Course: 4,
  TechnicalDoc: 5,
  Article: 6,
} as const;
export type SourceType = (typeof SourceType)[keyof typeof SourceType];

export const SourceStatus = {
  Planned: 1,
  InProgress: 2,
  Paused: 3,
  Completed: 4,
  Abandoned: 5,
} as const;
export type SourceStatus = (typeof SourceStatus)[keyof typeof SourceStatus];

export const VocabularyEntryType = {
  Word: 1,
  PhrasalVerb: 2,
  Idiom: 3,
  Expression: 4,
} as const;
export type VocabularyEntryType =
  (typeof VocabularyEntryType)[keyof typeof VocabularyEntryType];

export const PartOfSpeech = {
  Noun: 1,
  Verb: 2,
  Adjective: 3,
  Adverb: 4,
  Preposition: 5,
  Conjunction: 6,
  Pronoun: 7,
  Interjection: 8,
  Phrase: 9,
} as const;
export type PartOfSpeech = (typeof PartOfSpeech)[keyof typeof PartOfSpeech];

export const LanguageRegister = {
  Neutral: 1,
  Formal: 2,
  Informal: 3,
  Literary: 4,
  Slang: 5,
  Technical: 6,
} as const;
export type LanguageRegister =
  (typeof LanguageRegister)[keyof typeof LanguageRegister];

export const CefrLevel = {
  A1: 1,
  A2: 2,
  B1: 3,
  B2: 4,
  C1: 5,
  C2: 6,
} as const;
export type CefrLevel = (typeof CefrLevel)[keyof typeof CefrLevel];

export const ReviewQuality = {
  CompleteBlackout: 0,
  IncorrectButFamiliar: 1,
  IncorrectEasyRecall: 2,
  CorrectWithDifficulty: 3,
  CorrectWithHesitation: 4,
  PerfectRecall: 5,
} as const;
export type ReviewQuality = (typeof ReviewQuality)[keyof typeof ReviewQuality];

export const SourceDeleteMode = {
  DeleteWithAllItems: 1,
  MoveItemsToDefaultVault: 2,
} as const;
export type SourceDeleteMode =
  (typeof SourceDeleteMode)[keyof typeof SourceDeleteMode];

export type PreferredAccent = 'en-GB' | 'en-US';

// التسميات العربية الموحّدة للعرض في الشارات والبطاقات
export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  [SourceType.Book]: 'كتاب',
  [SourceType.Novel]: 'رواية',
  [SourceType.Podcast]: 'بودكاست',
  [SourceType.Course]: 'دورة تعليمية',
  [SourceType.TechnicalDoc]: 'توثيق تقني',
  [SourceType.Article]: 'مقال',
};

export const SOURCE_STATUS_LABELS: Record<SourceStatus, string> = {
  [SourceStatus.Planned]: 'مخطط له',
  [SourceStatus.InProgress]: 'قيد الدراسة',
  [SourceStatus.Paused]: 'متوقف مؤقتاً',
  [SourceStatus.Completed]: 'مكتمل',
  [SourceStatus.Abandoned]: 'متوقف نهائياً',
};

export const ENTRY_TYPE_LABELS: Record<VocabularyEntryType, string> = {
  [VocabularyEntryType.Word]: 'كلمة مفردة',
  [VocabularyEntryType.PhrasalVerb]: 'فعل مركب',
  [VocabularyEntryType.Idiom]: 'مصطلح مجازي',
  [VocabularyEntryType.Expression]: 'تعبير شائع',
};

export const PART_OF_SPEECH_LABELS: Record<PartOfSpeech, string> = {
  [PartOfSpeech.Noun]: 'اسم (Noun)',
  [PartOfSpeech.Verb]: 'فعل (Verb)',
  [PartOfSpeech.Adjective]: 'صفة (Adjective)',
  [PartOfSpeech.Adverb]: 'ظرف / حال (Adverb)',
  [PartOfSpeech.Preposition]: 'حرف جر (Preposition)',
  [PartOfSpeech.Conjunction]: 'أداة ربط (Conjunction)',
  [PartOfSpeech.Pronoun]: 'ضمير (Pronoun)',
  [PartOfSpeech.Interjection]: 'أداة تعجب (Interjection)',
  [PartOfSpeech.Phrase]: 'عبارة (Phrase)',
};

export const REGISTER_LABELS: Record<LanguageRegister, string> = {
  [LanguageRegister.Neutral]: 'محايد',
  [LanguageRegister.Formal]: 'رسمي',
  [LanguageRegister.Informal]: 'غير رسمي',
  [LanguageRegister.Literary]: 'أدبي',
  [LanguageRegister.Slang]: 'عامي دارج',
  [LanguageRegister.Technical]: 'تقني',
};

export const CEFR_LEVEL_LABELS: Record<CefrLevel, string> = {
  [CefrLevel.A1]: 'A1',
  [CefrLevel.A2]: 'A2',
  [CefrLevel.B1]: 'B1',
  [CefrLevel.B2]: 'B2',
  [CefrLevel.C1]: 'C1',
  [CefrLevel.C2]: 'C2',
};

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.User]: 'مستخدم',
  [UserRole.Admin]: 'مدير النظام',
};

export const ACCENT_OPTIONS: readonly UiSelectOption<PreferredAccent>[] = [
  { value: 'en-GB', label: 'البريطانية (en-GB)' },
  { value: 'en-US', label: 'الأمريكية (en-US)' },
];

// قوائم خيارات جاهزة لمكوّن UiSelectComponent
export const SOURCE_TYPE_OPTIONS: readonly UiSelectOption<SourceType>[] = (
  Object.values(SourceType) as SourceType[]
).map((value) => ({ value, label: SOURCE_TYPE_LABELS[value] }));

export const SOURCE_STATUS_OPTIONS: readonly UiSelectOption<SourceStatus>[] = (
  Object.values(SourceStatus) as SourceStatus[]
).map((value) => ({ value, label: SOURCE_STATUS_LABELS[value] }));

export const ENTRY_TYPE_OPTIONS: readonly UiSelectOption<VocabularyEntryType>[] = (
  Object.values(VocabularyEntryType) as VocabularyEntryType[]
).map((value) => ({ value, label: ENTRY_TYPE_LABELS[value] }));

export const PART_OF_SPEECH_OPTIONS: readonly UiSelectOption<PartOfSpeech>[] = (
  Object.values(PartOfSpeech) as PartOfSpeech[]
).map((value) => ({ value, label: PART_OF_SPEECH_LABELS[value] }));

export const REGISTER_OPTIONS: readonly UiSelectOption<LanguageRegister>[] = (
  Object.values(LanguageRegister) as LanguageRegister[]
).map((value) => ({ value, label: REGISTER_LABELS[value] }));

export const CEFR_LEVEL_OPTIONS: readonly UiSelectOption<CefrLevel>[] = (
  Object.values(CefrLevel) as CefrLevel[]
).map((value) => ({ value, label: CEFR_LEVEL_LABELS[value] }));

// خيارات تقييم مراجعة المفردات الأربعة المعتمدة في الواجهة فقط (القيمتان 1 و2 محجوزتان في العقد)
export interface VocabularyReviewUiOption {
  readonly quality: ReviewQuality;
  readonly label: string;
  readonly tone: 'danger' | 'highlight' | 'primary' | 'success';
}

export const VOCABULARY_REVIEW_UI_OPTIONS: readonly VocabularyReviewUiOption[] = [
  { quality: ReviewQuality.CompleteBlackout, label: 'نسيتها تماماً', tone: 'danger' },
  { quality: ReviewQuality.CorrectWithDifficulty, label: 'صعب', tone: 'highlight' },
  { quality: ReviewQuality.CorrectWithHesitation, label: 'جيد', tone: 'primary' },
  { quality: ReviewQuality.PerfectRecall, label: 'سهل', tone: 'success' },
];