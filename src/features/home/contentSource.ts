import {
  createContentRepository,
  isSupabaseConfigured,
  type ContentRepository,
} from '../../lib/content/contentRepository';
import { demoContentRepository } from './demoContentRepository';

export function getHomeContentRepository(): ContentRepository {
  if (!isSupabaseConfigured()) {
    return demoContentRepository;
  }

  return createContentRepository();
}
