import {
  createContentRepository,
  isSupabaseConfigured,
  type ContentRepository,
} from '../../lib/content/contentRepository';
import { demoContentRepository } from './demoContentRepository';

export function getHomeContentRepository(): ContentRepository {
  if (import.meta.env.DEV && !isSupabaseConfigured()) {
    return demoContentRepository;
  }

  return createContentRepository();
}
