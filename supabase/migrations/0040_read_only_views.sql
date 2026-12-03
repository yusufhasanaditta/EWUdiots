-- Views are for reading only. reviews_public and faculty_ratings run as their owner (to hide who wrote a review), so
-- the default write grants let any signed-in user edit or delete anyone's review through reviews_public, skipping
-- the "own reviews" policy. The app never writes through a view, so take every write grant away.
revoke insert, update, delete, truncate, trigger, references
  on public.reviews_public, public.faculty_ratings, public.blog_feed, public.resources_ranked
  from anon, authenticated;
