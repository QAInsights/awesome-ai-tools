export const AVATAR_FILES = Object.freeze([
    'robot-bell',
    'robot-dome',
    'robot-leaf',
    'robot-star',
    'robot-drop',
    'robot-hex',
    'robot-shield',
    'robot-bloom',
    'robot-capsule',
    'robot-telly',
    'robot-cog',
    'robot-cloud',
    'robot-arc',
    'robot-crate',
    'robot-cam',
    'robot-bean',
    'robot-comet',
    'robot-cat',
    'robot-dog',
    'robot-rabbit',
    'robot-hamster',
    'robot-fox',
    'robot-bear',
    'robot-owl',
    'robot-panda',
    'robot-lion',
    'robot-peacock',
    'robot-arch',
    'robot-block',
    'robot-reel',
    'robot-pebble',
    'robot-kettle',
    'blocks-bright-eyed',
    'blocks-side-eye-smirk',
    'blocks-manic-glee',
    'blocks-mischievous-plot',
    'blocks-zen-bliss',
    'blocks-shy-glance',
    'blocks-wink-swagger',
    'blocks-cheeky-bleb',
    'blocks-ecstatic-pop',
    'blocks-snooze-drift',
    'doodles-winking',
    'doodles-sparkling',
    'doodles-starry-grin',
    'doodles-smirking',
    'doodles-blissful',
    'doodles-beaming',
    'doodles-laughing-tear',
    'doodles-sunglasses',
    'doodles-heart-eyes',
    'doodles-shy',
    'doodles-tongue-out',
    'bloom-chuckle',
    'bloom-peeking',
    'bloom-wink',
    'bloom-smirk',
    'bloom-giddy',
    'bloom-drowsy',
]);

function fnv1a32(value) {
    let hash = 0x811c9dc5;
    for (const byte of new TextEncoder().encode(value)) {
        hash = Math.imul(hash ^ byte, 0x01000193);
    }
    return hash >>> 0;
}

export function avatarSrc(slug) {
    const file = AVATAR_FILES[fnv1a32(slug) % AVATAR_FILES.length];
    return `/avatars/${file}.svg`;
}
