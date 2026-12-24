-- Initial schema for a new Supabase project. Table notes are in AGENTS.md.

create table public."User" (
    user_id uuid primary key,
    email text not null unique,
    name text not null,
    date_of_birth date not null,
    supabase_uid uuid unique references auth.users (id)
);

create table public."Class" (
    class_id uuid primary key default gen_random_uuid(),
    name text not null
);

create table public."UserClass" (
    user_id uuid not null references public."User" (user_id),
    class_id uuid not null references public."Class" (class_id),
    role text not null,
    primary key (user_id, class_id)
);

create table public."Conversation" (
    conversation_id uuid primary key default gen_random_uuid(),
    student_id uuid not null references public."User" (user_id),
    class_id uuid not null references public."Class" (class_id),
    started_at timestamp not null,
    title text,
    summary text,
    last_active_at timestamptz
);

create table public."Message" (
    message_id uuid primary key default gen_random_uuid(),
    conversation_id uuid not null references public."Conversation" (conversation_id),
    role text not null,
    content text not null,
    "timestamp" timestamp not null,
    attachment_url text,
    attachment_name text,
    attachment_type text
);

-- Only the backend (service role) touches these tables. RLS with no policies
-- blocks anyone using the public anon key.
alter table public."User" enable row level security;
alter table public."Class" enable row level security;
alter table public."UserClass" enable row level security;
alter table public."Conversation" enable row level security;
alter table public."Message" enable row level security;

grant select, insert, update, delete
    on public."User", public."Class", public."UserClass", public."Conversation", public."Message"
    to service_role;

-- Private bucket, 50 MB per file. The browser uploads with the user's session,
-- then creates a signed URL, which needs select on the uploaded file.
insert into storage.buckets (id, name, public, file_size_limit)
values ('chat-attachments', 'chat-attachments', false, 52428800);

create policy "Users can upload chat attachments"
    on storage.objects for insert to authenticated
    with check (bucket_id = 'chat-attachments' and owner_id = (select auth.uid())::text);

create policy "Users can read their own chat attachments"
    on storage.objects for select to authenticated
    using (bucket_id = 'chat-attachments' and owner_id = (select auth.uid())::text);
