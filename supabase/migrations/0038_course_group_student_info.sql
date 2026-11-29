-- Migration 0038: Store student name, email, and student ID in course group members & messages.

alter table public.course_group_members 
  add column if not exists student_name text not null default '',
  add column if not exists student_email text not null default '',
  add column if not exists student_id text not null default '';

alter table public.course_group_messages
  add column if not exists author_name text not null default '',
  add column if not exists author_email text not null default '';

grant update on public.course_group_members to authenticated;

create policy "update my group membership" on public.course_group_members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
