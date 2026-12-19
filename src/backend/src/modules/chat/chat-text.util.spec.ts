import { removeDuplicateParagraphs } from './chat-text.util';

describe('removeDuplicateParagraphs', () => {
  it('removes repeated paragraphs while preserving unique content and citations', () => {
    expect(removeDuplicateParagraphs('Chào bạn.\n\nTour Đà Lạt [S1].\n\n tour   Đà Lạt [s1].\n\nHỏi mình nếu bạn cần thêm.'))
      .toBe('Chào bạn.\n\nTour Đà Lạt [S1].\n\nHỏi mình nếu bạn cần thêm.');
  });
});
