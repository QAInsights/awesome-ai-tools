-- Move zaps stored under stale tool ids (old catalog names, or ids written by the compare page) onto current catalog ids.

INSERT OR IGNORE INTO zap_votes (tool_id, voter_id, created_at, source)
    SELECT 'ibm-bob', voter_id, created_at, source FROM zap_votes WHERE tool_id = 'ibm-ibmbob';
DELETE FROM zap_votes WHERE tool_id = 'ibm-ibmbob';
INSERT INTO zap_legacy_counts (tool_id, count)
    SELECT 'ibm-bob', count FROM zap_legacy_counts WHERE tool_id = 'ibm-ibmbob'
    ON CONFLICT (tool_id) DO UPDATE SET count = zap_legacy_counts.count + excluded.count;
DELETE FROM zap_legacy_counts WHERE tool_id = 'ibm-ibmbob';

INSERT OR IGNORE INTO zap_votes (tool_id, voter_id, created_at, source)
    SELECT 'emergent-emergentsh', voter_id, created_at, source FROM zap_votes WHERE tool_id = 'emergentai-emergentsh';
DELETE FROM zap_votes WHERE tool_id = 'emergentai-emergentsh';
INSERT INTO zap_legacy_counts (tool_id, count)
    SELECT 'emergent-emergentsh', count FROM zap_legacy_counts WHERE tool_id = 'emergentai-emergentsh'
    ON CONFLICT (tool_id) DO UPDATE SET count = zap_legacy_counts.count + excluded.count;
DELETE FROM zap_legacy_counts WHERE tool_id = 'emergentai-emergentsh';

INSERT OR IGNORE INTO zap_votes (tool_id, voter_id, created_at, source)
    SELECT 'jetbrains-junie', voter_id, created_at, source FROM zap_votes WHERE tool_id = 'jetbrains-jetbrainsjunie';
DELETE FROM zap_votes WHERE tool_id = 'jetbrains-jetbrainsjunie';
INSERT INTO zap_legacy_counts (tool_id, count)
    SELECT 'jetbrains-junie', count FROM zap_legacy_counts WHERE tool_id = 'jetbrains-jetbrainsjunie'
    ON CONFLICT (tool_id) DO UPDATE SET count = zap_legacy_counts.count + excluded.count;
DELETE FROM zap_legacy_counts WHERE tool_id = 'jetbrains-jetbrainsjunie';

INSERT OR IGNORE INTO zap_votes (tool_id, voter_id, created_at, source)
    SELECT 'github-githubcopilot', voter_id, created_at, source FROM zap_votes WHERE tool_id = 'microsoftgithub-githubcopilot';
DELETE FROM zap_votes WHERE tool_id = 'microsoftgithub-githubcopilot';
INSERT INTO zap_legacy_counts (tool_id, count)
    SELECT 'github-githubcopilot', count FROM zap_legacy_counts WHERE tool_id = 'microsoftgithub-githubcopilot'
    ON CONFLICT (tool_id) DO UPDATE SET count = zap_legacy_counts.count + excluded.count;
DELETE FROM zap_legacy_counts WHERE tool_id = 'microsoftgithub-githubcopilot';

INSERT OR IGNORE INTO zap_votes (tool_id, voter_id, created_at, source)
    SELECT 'openai-codexcli', voter_id, created_at, source FROM zap_votes WHERE tool_id = 'openai-openaicodexcli';
DELETE FROM zap_votes WHERE tool_id = 'openai-openaicodexcli';
INSERT INTO zap_legacy_counts (tool_id, count)
    SELECT 'openai-codexcli', count FROM zap_legacy_counts WHERE tool_id = 'openai-openaicodexcli'
    ON CONFLICT (tool_id) DO UPDATE SET count = zap_legacy_counts.count + excluded.count;
DELETE FROM zap_legacy_counts WHERE tool_id = 'openai-openaicodexcli';

INSERT OR IGNORE INTO zap_votes (tool_id, voter_id, created_at, source)
    SELECT 'cline-cline', voter_id, created_at, source FROM zap_votes WHERE tool_id = 'opensource-cline';
DELETE FROM zap_votes WHERE tool_id = 'opensource-cline';
INSERT INTO zap_legacy_counts (tool_id, count)
    SELECT 'cline-cline', count FROM zap_legacy_counts WHERE tool_id = 'opensource-cline'
    ON CONFLICT (tool_id) DO UPDATE SET count = zap_legacy_counts.count + excluded.count;
DELETE FROM zap_legacy_counts WHERE tool_id = 'opensource-cline';

INSERT OR IGNORE INTO zap_votes (tool_id, voter_id, created_at, source)
    SELECT 'playcode-playcode', voter_id, created_at, source FROM zap_votes WHERE tool_id = 'playcode-playcodeai';
DELETE FROM zap_votes WHERE tool_id = 'playcode-playcodeai';
INSERT INTO zap_legacy_counts (tool_id, count)
    SELECT 'playcode-playcode', count FROM zap_legacy_counts WHERE tool_id = 'playcode-playcodeai'
    ON CONFLICT (tool_id) DO UPDATE SET count = zap_legacy_counts.count + excluded.count;
DELETE FROM zap_legacy_counts WHERE tool_id = 'playcode-playcodeai';

INSERT OR IGNORE INTO zap_votes (tool_id, voter_id, created_at, source)
    SELECT 'sourcegraph-cody', voter_id, created_at, source FROM zap_votes WHERE tool_id = 'sourcegraph-sourcegraphcody';
DELETE FROM zap_votes WHERE tool_id = 'sourcegraph-sourcegraphcody';
INSERT INTO zap_legacy_counts (tool_id, count)
    SELECT 'sourcegraph-cody', count FROM zap_legacy_counts WHERE tool_id = 'sourcegraph-sourcegraphcody'
    ON CONFLICT (tool_id) DO UPDATE SET count = zap_legacy_counts.count + excluded.count;
DELETE FROM zap_legacy_counts WHERE tool_id = 'sourcegraph-sourcegraphcody';

INSERT OR IGNORE INTO zap_votes (tool_id, voter_id, created_at, source)
    SELECT 'paradev-superset', voter_id, created_at, source FROM zap_votes WHERE tool_id = 'superset-superset';
DELETE FROM zap_votes WHERE tool_id = 'superset-superset';
INSERT INTO zap_legacy_counts (tool_id, count)
    SELECT 'paradev-superset', count FROM zap_legacy_counts WHERE tool_id = 'superset-superset'
    ON CONFLICT (tool_id) DO UPDATE SET count = zap_legacy_counts.count + excluded.count;
DELETE FROM zap_legacy_counts WHERE tool_id = 'superset-superset';

INSERT OR IGNORE INTO zap_votes (tool_id, voter_id, created_at, source)
    SELECT 'sweep-sweep', voter_id, created_at, source FROM zap_votes WHERE tool_id = 'sweep-sweepai';
DELETE FROM zap_votes WHERE tool_id = 'sweep-sweepai';
INSERT INTO zap_legacy_counts (tool_id, count)
    SELECT 'sweep-sweep', count FROM zap_legacy_counts WHERE tool_id = 'sweep-sweepai'
    ON CONFLICT (tool_id) DO UPDATE SET count = zap_legacy_counts.count + excluded.count;
DELETE FROM zap_legacy_counts WHERE tool_id = 'sweep-sweepai';
