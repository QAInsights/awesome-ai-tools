-- Cursor became Grok Build on 2026-11-30 (SpaceXSI rebrand). Move Cursor's user data onto grok-build.

INSERT OR IGNORE INTO zap_votes (tool_id, voter_id, created_at, source)
    SELECT 'x-grokbuild', voter_id, created_at, source FROM zap_votes WHERE tool_id = 'anysphere-cursor';
DELETE FROM zap_votes WHERE tool_id = 'anysphere-cursor';

INSERT INTO zap_legacy_counts (tool_id, count)
    SELECT 'x-grokbuild', count FROM zap_legacy_counts WHERE tool_id = 'anysphere-cursor'
    ON CONFLICT (tool_id) DO UPDATE SET count = zap_legacy_counts.count + excluded.count;
DELETE FROM zap_legacy_counts WHERE tool_id = 'anysphere-cursor';

UPDATE OR IGNORE favorites SET tool_slug = 'grok-build' WHERE tool_slug = 'cursor';
DELETE FROM favorites WHERE tool_slug = 'cursor';

UPDATE OR IGNORE follows SET tool_slug = 'grok-build' WHERE tool_slug = 'cursor';
DELETE FROM follows WHERE tool_slug = 'cursor';

UPDATE stack_items SET usage_notes = (SELECT c.usage_notes FROM stack_items c WHERE c.stack_id = stack_items.stack_id AND c.tool_slug = 'cursor' AND (c.enabled = 1 OR stack_items.enabled = 0)) WHERE tool_slug = 'grok-build' AND usage_notes IS NULL AND EXISTS (SELECT 1 FROM stack_items c WHERE c.stack_id = stack_items.stack_id AND c.tool_slug = 'cursor' AND (c.enabled = 1 OR stack_items.enabled = 0) AND c.usage_notes IS NOT NULL);
UPDATE OR IGNORE stack_items SET tool_slug = 'grok-build' WHERE tool_slug = 'cursor';
DELETE FROM stack_items WHERE tool_slug = 'cursor';

DELETE FROM switch_votes WHERE source_tool = 'grok-build' AND target_tool = 'cursor' AND voter_key IN (SELECT voter_key FROM switch_votes WHERE source_tool = 'cursor');
UPDATE OR IGNORE switch_votes SET source_tool = 'grok-build' WHERE source_tool = 'cursor';
DELETE FROM switch_votes WHERE source_tool = 'cursor';
UPDATE switch_votes SET target_tool = 'grok-build' WHERE target_tool = 'cursor';
DELETE FROM switch_votes WHERE source_tool = target_tool;
