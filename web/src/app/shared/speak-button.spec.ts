import { TestBed } from '@angular/core/testing';

import { SpeakButton } from './speak-button';
import { Speech, findVoice } from './speech';

function render(supported: boolean) {
  const speak = vi.fn();
  TestBed.configureTestingModule({
    imports: [SpeakButton],
    providers: [{ provide: Speech, useValue: { supported, speak } }],
  });
  const fixture = TestBed.createComponent(SpeakButton);
  fixture.componentRef.setInput('text', '雨が降っている。');
  fixture.componentRef.setInput('language', 'ja');
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return { el, speak };
}

describe('SpeakButton', () => {
  it('speaks the text in its language', () => {
    const { el, speak } = render(true);
    const button = el.querySelector('button')!;
    expect(button.getAttribute('aria-label')).toBe('念出「雨が降っている。」');

    button.click();
    expect(speak).toHaveBeenCalledWith('雨が降っている。', 'ja');
  });

  it('does not trigger the clickable area around it', () => {
    const { el } = render(true);
    const outer = vi.fn();
    el.addEventListener('click', outer);
    el.querySelector('button')!.click();
    expect(outer).not.toHaveBeenCalled();
  });

  it('hidden when the browser has no speech', () => {
    const { el } = render(false);
    expect(el.querySelector('button')).toBeNull();
  });
});

describe('Speech', () => {
  const cancel = vi.fn();
  const speak = vi.fn();
  const voice = (name: string, lang: string) => ({ name, lang }) as SpeechSynthesisVoice;
  const voices = [voice('Albert', 'en-US'), voice('Samantha', 'en-US'), voice('Kyoko', 'ja-JP')];

  beforeEach(() => {
    cancel.mockReset();
    speak.mockReset();
    vi.stubGlobal('speechSynthesis', { cancel, speak, getVoices: () => voices });
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        lang = '';
        rate = 1;
        constructor(public text: string) {}
      },
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  it('stops what is playing, then speaks with the language voice', () => {
    const speech = new Speech();
    speech.speak('rain', 'en');

    expect(cancel).toHaveBeenCalled();
    expect(speak).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'rain', lang: 'en-US', voice: voices[1] }),
    );

    speech.speak('雨', 'ja');
    expect(speak).toHaveBeenLastCalledWith(
      expect.objectContaining({ lang: 'ja-JP', voice: voices[2] }),
    );
  });

  it('picks a preferred voice, never just the first one of the language', () => {
    expect(findVoice(voices, 'en')?.name).toBe('Samantha');
    expect(findVoice([voice('Google US English', 'en-US')], 'en')?.name).toBe('Google US English');
    // 沒有偏好的語音：不指定，交給瀏覽器
    expect(findVoice([voice('Albert', 'en-US')], 'en')).toBeUndefined();
  });

  it('blank text: says nothing', () => {
    new Speech().speak('  ', 'en');
    expect(speak).not.toHaveBeenCalled();
  });
});
