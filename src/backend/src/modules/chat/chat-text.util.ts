export function removeDuplicateParagraphs(answer: string) {
  const paragraphs = answer.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean);
  const seen = new Set<string>();
  return paragraphs.filter((paragraph) => {
    const key = answerParagraphKey(paragraph);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).join('\n\n');
}

export function answerParagraphKey(paragraph: string) {
  return paragraph.replace(/\s+/g, ' ').toLocaleLowerCase('vi-VN');
}

export function isInternalStateParagraph(paragraph: string) {
  const folded = paragraph.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
  if (/\b(minh da ghi nhan|thong tin hien tai cua ban la|du lieu da thu thap|cac thong tin con thieu|user travel context|nhu cau noi bo|conversation state)\b/.test(folded)) return true;
  if (/\((?:chua ro moi nguoi hay tong|chua xac dinh|khong co du lieu|missing information)\)/.test(folded)) return true;
  if (/\b(?:budget_(?:basis|scope|amount)|departure_(?:date|location)|number_of_travelers)\s*:/.test(folded)) return true;
  const fields = folded.match(/\b(ngay di|ngay ve|so khach|so nguoi|ngan sach|so thich da noi|di cung|thoi luong)\s*:/g);
  const jsonKeys = folded.match(/"(?:departuredate|travelers|budgetamountvnd|budgetbasis|budgetscope|durationdays|preferences)"\s*:/g);
  return (fields?.length || 0) >= 2 || (jsonKeys?.length || 0) > 0;
}
