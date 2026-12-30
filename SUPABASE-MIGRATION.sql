-- TUBNEXA feature migration
-- Run once in Supabase Dashboard > SQL Editor.
-- Adds reaction type, comment reply support, uniqueness and secure view counting.

alter table public.likes
  add column if not exists reaction text not null default 'like';

alter table public.likes
  drop constraint if exists likes_reaction_check;
alter table public.likes
  add constraint likes_reaction_check check (reaction in ('like','dislike'));

alter table public.comments
  add column if not exists parent_id uuid references public.comments(id) on delete cascade;

create unique index if not exists likes_one_reaction_per_user_video
  on public.likes(user_id, video_id);

create unique index if not exists subscriptions_one_per_pair
  on public.subscriptions(subscriber_id, channel_id);

create index if not exists comments_video_created_idx
  on public.comments(video_id, created_at desc);

create or replace function public.increment_video_view(video_id uuid)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_views bigint;
begin
  update public.videos
  set views = coalesce(views, 0) + 1
  where id = video_id
  returning views into new_views;

  return new_views;
end;
$$;

revoke all on function public.increment_video_view(uuid) from public;
grant execute on function public.increment_video_view(uuid) to anon, authenticated;
