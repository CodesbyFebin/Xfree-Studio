import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectLanguage, routeLanguage } from '../src/language';

test('English and Latin-script prompts route as English', () => {
  assert.equal(detectLanguage('Build a small notes app with dark mode'), 'en');
  assert.equal(detectLanguage('12345 !!!'), 'en');
  assert.equal(routeLanguage('Build a small notes app').instruction, '');
  assert.deepEqual(routeLanguage('Build a small notes app').deviceLanguages, ['en']);
});

test('Indian-language prompts are detected by script, including Malayalam', () => {
  const samples: Array<[string, string]> = [
    ['എനിക്ക് ഒരു ചെറിയ നോട്ട്സ് ആപ്പ് വേണം', 'ml'],
    ['मुझे एक नोट्स ऐप बनाना है', 'hi'],
    ['எனக்கு ஒரு சிறிய குறிப்பு செயலி வேண்டும்', 'ta'],
    ['నాకు ఒక చిన్న నోట్స్ యాప్ కావాలి', 'te'],
    ['ನನಗೆ ಒಂದು ಸಣ್ಣ ನೋಟ್ಸ್ ಅಪ್ಲಿಕೇಶನ್ ಬೇಕು', 'kn'],
    ['আমার একটি ছোট নোট অ্যাপ দরকার', 'bn'],
    ['મને એક નાની નોંધ એપ જોઈએ છે', 'gu'],
    ['ਮੈਨੂੰ ਇੱਕ ਛੋਟੀ ਨੋਟਸ ਐਪ ਚਾਹੀਦੀ ਹੈ', 'pa'],
    ['ମୋତେ ଏକ ଛୋଟ ନୋଟ୍ ଆପ୍ ଦରକାର', 'or'],
    ['مجھے ایک چھوٹا نوٹس ایپ چاہیے', 'ur'],
  ];
  for (const [text, expected] of samples) {
    assert.equal(detectLanguage(text), expected, text);
  }
});

test('a mixed prompt follows the script that carries the most letters', () => {
  assert.equal(detectLanguage('എനിക്ക് ഒരു notes app വേണം, dark mode ഉള്ളത്'), 'ml');
  assert.equal(detectLanguage('Build a notes app — "ഒരു ആപ്പ്"'), 'en');
  assert.equal(detectLanguage('Build a simple notes app in React for my team. ഒരു'), 'en');
});

test('a non-English prompt declares its language and asks for an answer in it', () => {
  const routing = routeLanguage('എനിക്ക് ഒരു ചെറിയ നോട്ട്സ് ആപ്പ് വേണം');
  assert.equal(routing.tag, 'ml');
  assert.equal(routing.name, 'Malayalam');
  assert.deepEqual(routing.deviceLanguages, ['ml', 'en']);
  assert.match(routing.instruction, /Malayalam/);
  assert.match(routing.instruction, /Keep code, file paths and identifiers in English/);
});


test('the non-English instruction is repeated in the target language', () => {
  const ml = routeLanguage('ഒരു ചെറിയ നോട്ട്സ് ആപ്പ് വേണം');
  assert.equal(ml.tag, 'ml');
  assert.match(ml.instruction, /Malayalam \(ml\)/);
  assert.match(ml.instruction, /മലയാളത്തിൽ/);
  const hi = routeLanguage('मुझे एक नोट्स ऐप बनाना है');
  assert.match(hi.instruction, /हिंदी/);
  assert.equal(routeLanguage('Build a notes app').instruction, '');
});
