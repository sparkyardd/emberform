const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase.sql'), 'utf8');
const checks = fs.readFileSync(path.join(__dirname, '..', 'supabase_security_checks.sql'), 'utf8');

function functionBody(name) {
  const start = sql.indexOf(`function public.${name}(`);
  assert.notEqual(start, -1, `Missing function ${name}`);
  const next = sql.indexOf('$$;', start);
  assert.notEqual(next, -1, `Unclosed function ${name}`);
  return sql.slice(start, next + 3);
}

test('sensitive database functions use an empty search_path', () => {
  for (const name of ['can_edit', 'save_form_data', 'save_form_private', 'submit']) {
    assert.match(functionBody(name), /security definer[\s\S]*?set search_path\s*=\s*''/i);
  }
});

test('legacy column-level grants cannot bypass the save RPC', () => {
  assert.match(sql, /revoke\s+update\s*\(data,\s*published,\s*by\)\s+on\s+public\.forms\s+from\s+anon,\s*authenticated/i);
  assert.match(sql, /grant\s+update\s*\(published,\s*by\)\s+on\s+public\.forms\s+to\s+authenticated/i);
  assert.match(checks, /has_column_privilege\('authenticated',[\s\S]*?'data',[\s\S]*?'UPDATE'/i);
});

test('private metadata and response writes are restricted to RPCs', () => {
  assert.match(sql, /grant\s+select\s+on\s+public\.form_private\s+to\s+authenticated/i);
  assert.match(sql, /grant\s+select\s+on\s+public\.responses\s+to\s+authenticated/i);
  assert.doesNotMatch(sql, /grant\s+(?:all|insert|update)\s+on\s+public\.(?:form_private|responses)\s+to\s+anon/i);
  assert.match(sql, /only the owner may change editors/i);
  assert.match(functionBody('save_form_private'), /normalized_current_editors[\s\S]*?normalized_editors is distinct from normalized_current_editors/i);
});

test('submission validation checks file ownership and stored object existence', () => {
  const submit = functionBody('submit');
  assert.match(submit, /\^'\s*\|\|\s*fid::text\s*\|\|\s*'\//i);
  assert.match(submit, /from storage\.objects[\s\S]*?bucket_id\s*=\s*'files'[\s\S]*?object\.name\s*=\s*\(v\s*#>>\s*'\{\}'\)/i);
  assert.match(submit, /octet_length\(ans::text\)\s*>\s*50000/i);
  assert.match(submit, /active_ids := public\.active_question_ids\(d, ans\)/i);
});

test('branch targets must be later non-empty sections and json object counts use supported primitives', () => {
  const validator = functionBody('valid_form_data');
  assert.match(validator, /item\.ordinality\s*>\s*q_ord/i);
  assert.match(validator, /item\.value\s*->>\s*'type'\s*=\s*'section'/i);
  assert.match(validator, /boundary_ord\s+is\s+null[\s\S]*?item\.value\s*->>\s*'type'\s*<>\s*'section'/i);
  assert.match(sql, /count\(\*\)\s+into\s+answers_count\s+from\s+jsonb_object_keys\(ans\)/i);
  assert.doesNotMatch(sql, /jsonb_object_length/i);
  assert.match(functionBody('save_form_data'), /from public\.form_private[\s\S]*?for share/i);
});


test('workspace security exposes safe public routes but keeps private integration secrets hidden', () => {
  assert.match(sql, /workspace_member_read[\s\S]*?public\.can_view\(form_id\)/i);
  assert.match(sql, /revoke all on function public\.can_view\(uuid\) from public[\s\S]*?grant execute on function public\.can_view\(uuid\) to anon, authenticated/i);
  assert.match(sql, /grant select on public\.form_workspace to anon/i);
  assert.match(sql, /create or replace function public\.get_form_integrations[\s\S]*?resend_configured[\s\S]*?telegram_configured/i);
  assert.match(sql, /revoke all on public\.form_folders, public\.form_workspace, public\.form_settings, public\.form_integrations/i);
  assert.match(sql, /grant select on public\.form_versions, public\.form_analytics, public\.form_members to authenticated/i);
  assert.match(sql, /create or replace function public\.api_list_form_responses[\s\S]*?extensions\.crypt/i);
  assert.match(sql, /create or replace function public\.dispatch_form_webhooks[\s\S]*?api\.resend\.com/i);
  assert.match(sql, /create or replace function public\.dispatch_form_webhooks[\s\S]*?api\.telegram\.org/i);
});

test('new settings and member validation patterns use PostgreSQL-safe regexes', () => {
  assert.ok(sql.includes("and (p_settings ->> 'closes_at') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T')"));
  assert.ok(sql.includes("if normalized_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'"));
  assert.doesNotMatch(sql, /\\\\d\{4\}|\\\\\./);
});

test('new forms receive default settings and integrations rows', () => {
  assert.match(sql, /insert into public\.form_settings\(form_id, owner\)[\s\S]*?select f\.id, f\.owner from public\.forms/i);
  assert.match(sql, /insert into public\.form_integrations\(form_id, owner\)[\s\S]*?select f\.id, f\.owner from public\.forms/i);
  assert.match(sql, /create or replace function public\.create_form_workspace[\s\S]*?insert into public\.form_settings\(form_id, owner\) values \(new\.id, new\.owner\)/i);
});

test('shuffle starts only after hydration to avoid random SSR markup', () => {
  const formView = fs.readFileSync(path.join(__dirname, '..', 'lib', 'form', 'FormView.tsx'), 'utf8');
  assert.match(formView, /const \[clientReady, setClientReady\] = useState\(false\)/);
  assert.match(formView, /if \(clientReady && shuffleQuestions/);
  assert.match(formView, /clientReady && shuffleOptions/);
});

test('public REST endpoint verifies a bearer token before returning data', () => {
  const route = fs.readFileSync(path.join(__dirname, '..', 'app', 'api', 'v1', 'forms', '[id]', 'responses', 'route.ts'), 'utf8');
  assert.match(route, /authorization[\s\S]*?Bearer/i);
  assert.match(route, /api_list_form_responses/);
  assert.match(route, /Cache-Control.*no-store/i);
});


test('Telegram delivery enables pg_net, keeps the bot token server-side, and reports API status', () => {
  assert.match(sql, /create extension if not exists pg_net with schema extensions/i);
  assert.match(sql, /create table if not exists public\.telegram_test_deliveries[\s\S]*?enable row level security/i);
  const getIntegrations = functionBody('get_form_integrations');
  assert.match(getIntegrations, /telegram_configured/);
  assert.doesNotMatch(getIntegrations, /'telegram_bot_token'\s*,/i);

  const testTelegram = functionBody('test_telegram_integration');
  assert.match(testTelegram, /form_owner is distinct from auth\.uid\(\)/i);
  assert.match(testTelegram, /p_language text default 'en'/i);
  assert.match(testTelegram, /coalesce\(preference\.locale, p_language, 'ru'\)[\s\S]*?left join public\.user_preferences preference/i);
  assert.match(testTelegram, /case lower\(coalesce\(notification_language, 'ru'\)\)/i);
  assert.match(testTelegram, /when 'ru' then 'Emberform: уведомления Telegram подключены\. Это тестовое сообщение\.'/i);
  assert.match(testTelegram, /else 'Emberform: Telegram notifications are connected\. This is a test message\.'/i);
  assert.match(testTelegram, /net\.http_post[\s\S]*?api\.telegram\.org[\s\S]*?sendMessage/i);
  assert.match(testTelegram, /insert into public\.telegram_test_deliveries/i);
  assert.match(testTelegram, /get stacked diagnostics[\s\S]*?message_text/i);

  const statusTelegram = functionBody('get_telegram_test_status');
  assert.match(statusTelegram, /owner = auth\.uid\(\)/i);
  assert.match(statusTelegram, /net\._http_response/i);
  assert.match(statusTelegram, /response_body\s*->>\s*'ok'/i);
  assert.match(sql, /grant execute on function public\.test_telegram_integration\(uuid,\s*text\) to authenticated/i);
  assert.match(sql, /grant execute on function public\.get_telegram_test_status\(uuid\) to authenticated/i);
  assert.match(checks, /telegram_test_deliveries[\s\S]*?owner-only status RPC/i);
  assert.match(checks, /test_telegram_integration\(uuid,\s*text\)[\s\S]*?get_telegram_test_status\(uuid\)/i);

  const panel = fs.readFileSync(path.join(__dirname, '..', 'lib', 'editor', 'components', 'SettingsPanel.tsx'), 'utf8');
  assert.match(panel, /Telegram notifications/);
  assert.match(panel, /Отправить тест/);
  assert.match(panel, /test_telegram_integration/);
  assert.match(panel, /p_language:\s*locale/);
  assert.match(panel, /get_telegram_test_status/);
});


test('chat and email notifications render question titles and readable answers', () => {
  const formatter = functionBody('format_response_value');
  assert.match(formatter, /jsonb_typeof\(p_value\)/i);
  assert.match(formatter, /jsonb_array_elements\(p_value\)/i);
  assert.match(formatter, /jsonb_each\(p_value\)/i);
  assert.match(formatter, /position\('\]\(mailto:' in rendered\)/i);
  assert.match(formatter, /then 'Да' else 'Нет'/i);

  const dispatch = functionBody('dispatch_form_webhooks');
  assert.match(dispatch, /select f\.owner, f\.data into form_owner, form_data[\s\S]*?from public\.forms f/i);
  assert.match(dispatch, /jsonb_array_elements\(coalesce\(form_data -> 'questions'/i);
  assert.match(dispatch, /question_record\.item ->> 'title'/i);
  assert.match(dispatch, /select preference\.locale from public\.user_preferences preference[\s\S]*?preference\.user_id = form_owner/i);
  assert.match(dispatch, /public\.format_response_value\(new\.answers -> question_id, notification_language\)/i);
  assert.match(dispatch, /New response in Emberform[\s\S]*?Новый ответ в Emberform/i);
  assert.match(dispatch, /E'\\nForm: '[\s\S]*?E'\\nScore: '/i);
  assert.doesNotMatch(dispatch, /format_response_value\(new\.answers -> question_id, 'ru'\)/i);
  assert.match(dispatch, /jsonb_build_object\(\s*'event', 'response\.created'[\s\S]*?'answers', new\.answers/i);
  assert.doesNotMatch(dispatch, /new\.answers::text/i);
  assert.doesNotMatch(dispatch, /new\.form_id::text/i);
  assert.doesNotMatch(dispatch, /'Ответ: ' \|\| new\.id::text/i);
  assert.match(dispatch, /length\(response_text\) > 3900/i);

  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase_migration_user_locale_notifications.sql'), 'utf8');
  assert.match(migration, /create table if not exists public\.user_preferences/i);
  assert.match(migration, /references auth\.users on delete cascade/i);
  assert.match(migration, /user_preferences_select_own[\s\S]*?user_id = auth\.uid\(\)/i);
  assert.match(migration, /revoke all on public\.user_preferences from public, anon, authenticated/i);
  assert.match(migration, /create or replace function public\.dispatch_form_webhooks/i);
  assert.match(migration, /preference\.locale/i);
  assert.match(migration, /public\.format_response_value\(new\.answers -> question_id, notification_language\)/i);
  assert.match(migration, /question_record record;/i);
  assert.match(migration, /for question_record in[\s\S]*?select value as item from jsonb_array_elements/i);
  assert.doesNotMatch(migration, /^\s*question_item jsonb;/mi);
});


test('account language preference is stored in a private, owner-scoped database table', () => {
  assert.match(sql, /create table if not exists public\.user_preferences[\s\S]*?user_id uuid primary key references auth\.users/i);
  assert.match(sql, /locale text not null default 'ru' check \(locale in \('ru', 'en'\)\)/i);
  assert.match(sql, /alter table public\.user_preferences enable row level security/i);
  assert.match(sql, /user_preferences_select_own[\s\S]*?using \(user_id = auth\.uid\(\)\)/i);
  assert.match(sql, /user_preferences_insert_own[\s\S]*?with check \(user_id = auth\.uid\(\)\)/i);
  assert.match(sql, /user_preferences_update_own[\s\S]*?with check \(user_id = auth\.uid\(\)\)/i);
  assert.match(sql, /revoke all on public\.user_preferences from public, anon, authenticated/i);
  assert.match(sql, /grant select, insert, update on public\.user_preferences to authenticated/i);
});
