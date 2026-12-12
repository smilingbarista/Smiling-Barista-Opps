alter table events
  add column personalization_checklist jsonb not null default '{
    "zeil": {"selected": false, "done": false, "note": ""},
    "bekers": {"selected": false, "done": false, "note": ""},
    "menu": {"selected": false, "done": false, "note": ""}
  }'::jsonb;

update events
set personalization_checklist = jsonb_build_object(
  'zeil', jsonb_build_object(
    'selected', coalesce(personalization_items, '') ~* 'zeil',
    'done', false,
    'note', ''
  ),
  'bekers', jsonb_build_object(
    'selected', coalesce(personalization_items, '') ~* 'bekers?',
    'done', false,
    'note', ''
  ),
  'menu', jsonb_build_object(
    'selected', coalesce(personalization_items, '') ~* 'menu',
    'done', false,
    'note', ''
  )
)
where personalization_items is not null;