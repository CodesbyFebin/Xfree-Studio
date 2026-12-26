// Language routing for prompts.
//
// The app previously told the on-device model to expect English only. This
// module detects the script of the prompt and returns:
//   - the language tag and its English name,
//   - the languages to declare to the on-device model,
//   - an instruction telling the model which language to answer in.
//
// Detection is script-based: it reads Unicode ranges, so it identifies the
// writing system reliably and the language only where the script maps to one
// language (Malayalam, Tamil, Telugu, Kannada, Gujarati, Gurmukhi, Odia,
// Bengali, Devanagari -> Hindi). Latin-script text is treated as English.
// A mixed prompt is assigned the script that carries the most letters.

export type LanguageTag = 'en' | 'hi' | 'ml' | 'ta' | 'te' | 'kn' | 'bn' | 'gu' | 'mr' | 'pa' | 'or' | 'ur';

export type LanguageRouting = {
  tag: LanguageTag;
  name: string;
  /** Languages to declare to the on-device model, most specific first. */
  deviceLanguages: string[];
  /** Instruction appended to the prompt when the answer should not be English. */
  instruction: string;
};

const SCRIPTS: Array<{ tag: LanguageTag; name: string; pattern: RegExp }> = [
  { tag: 'ml', name: 'Malayalam', pattern: /[\u0D00-\u0D7F]/g },
  { tag: 'ta', name: 'Tamil', pattern: /[\u0B80-\u0BFF]/g },
  { tag: 'te', name: 'Telugu', pattern: /[\u0C00-\u0C7F]/g },
  { tag: 'kn', name: 'Kannada', pattern: /[\u0C80-\u0CFF]/g },
  { tag: 'bn', name: 'Bengali', pattern: /[\u0980-\u09FF]/g },
  { tag: 'gu', name: 'Gujarati', pattern: /[\u0A80-\u0AFF]/g },
  { tag: 'pa', name: 'Punjabi', pattern: /[\u0A00-\u0A7F]/g },
  { tag: 'or', name: 'Odia', pattern: /[\u0B00-\u0B7F]/g },
  { tag: 'ur', name: 'Urdu', pattern: /[\u0600-\u06FF]/g },
  { tag: 'hi', name: 'Hindi', pattern: /[\u0900-\u097F]/g },
];

const NAMES: Record<LanguageTag, string> = {
  en: 'English', hi: 'Hindi', ml: 'Malayalam', ta: 'Tamil', te: 'Telugu', kn: 'Kannada',
  bn: 'Bengali', gu: 'Gujarati', mr: 'Marathi', pa: 'Punjabi', or: 'Odia', ur: 'Urdu',
};

/** A short instruction in the target language itself; small models follow it better. */
const NATIVE_INSTRUCTION: Partial<Record<LanguageTag, string>> = {
  ml: 'മുഴുവൻ ഉത്തരവും മലയാളത്തിൽ എഴുതുക. ഇംഗ്ലീഷിൽ എഴുതരുത്.',
  hi: 'पूरा उत्तर हिंदी में लिखें। अंग्रेज़ी में न लिखें।',
};

/** Count letters of each supported script and return the dominant one. */
export function detectLanguage(text: string): LanguageTag {
  const input = text || '';
  const latin = input.match(/[A-Za-z]/g);
  let best: { tag: LanguageTag; count: number } = { tag: 'en', count: latin ? latin.length : 0 };
  for (const script of SCRIPTS) {
    const matches = input.match(script.pattern);
    const count = matches ? matches.length : 0;
    if (count > best.count) best = { tag: script.tag, count };
  }
  return best.count > 0 ? best.tag : 'en';
}

export function routeLanguage(text: string): LanguageRouting {
  const tag = detectLanguage(text);
  const name = NAMES[tag];
  if (tag === 'en') {
    return { tag, name, deviceLanguages: ['en'], instruction: '' };
  }
  return {
    tag,
    name,
    deviceLanguages: [tag, 'en'],
    instruction: `Write the entire response in ${name} (${tag}). ${NATIVE_INSTRUCTION[tag] ? `${NATIVE_INSTRUCTION[tag]} ` : ''}Keep code, file paths and identifiers in English.`,
  };
}
