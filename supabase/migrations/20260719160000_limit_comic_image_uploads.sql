update storage.buckets
set
  file_size_limit = 10485760,
  allowed_mime_types = array[
    'image/avif',
    'image/gif',
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
where id = 'comic-pages';
