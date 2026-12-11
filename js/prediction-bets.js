const BET_VERSION = 'v1';

function orderedIds(ids) {
    return [...ids].sort();
}

export function encodeBets(mine, ids) {
    const code = orderedIds(ids).map(id => mine[id] === 'yes' ? 'y' : mine[id] === 'no' ? 'n' : '-').join('');
    return `#${BET_VERSION}:${code}`;
}

export function decodeBets(hash, ids) {
    const value = String(hash ?? '').replace(/^#/, '');
    const separator = value.indexOf(':');
    if (separator < 0 || value.slice(0, separator) !== BET_VERSION) return null;
    const code = value.slice(separator + 1);
    const ordered = orderedIds(ids);
    if (code.length !== ordered.length || !/^[yn-]*$/.test(code)) return null;
    return Object.fromEntries(ordered.flatMap((id, index) => {
        const vote = code[index] === 'y' ? 'yes' : code[index] === 'n' ? 'no' : null;
        return vote ? [[id, vote]] : [];
    }));
}
