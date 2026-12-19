export interface ChatTourCard {
  tour_id: number;
  name: string;
  slug: string;
  image: string | null;
  duration_days: number;
  destinations: string[];
  price_options: Array<{ label: string; price: number }>;
}

export interface ChatSource {
  ref: string;
  key: string;
  type: string;
  source_id: number;
  title: string;
  similarity: number;
  url?: string;
}

export interface ChatMessageView {
  role: 'user' | 'assistant';
  content: string;
  sources?: ChatSource[];
  tours?: ChatTourCard[];
  quickReplies?: string[];
  status?: string;
  failed?: boolean;
}
