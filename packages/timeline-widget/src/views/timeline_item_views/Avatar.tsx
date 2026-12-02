import type { CSSProperties, FC } from "react";

/** `alice` of `@alice:example.org`: what the views show as a user's name (no profiles are loaded). */
export const displayName = (userId: string) => userId.replace(/^@/, "").split(":")[0] || userId;

/** The first letter or digit of the name (`_discord_123` → `D`), or its first character. */
const initial = (userId: string) => {
  const name = displayName(userId);
  return (name.match(/[\p{L}\p{N}]/u)?.[0] ?? name.charAt(0)).toUpperCase();
};

/** A stable hue (0–359) per user id. */
const hue = (userId: string) => {
  let h = 0;
  for (const c of userId) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
};

/** A round avatar: the first letter of the user's name on a colour of their own. `s` 20 px, `m` 32 px. */
export const Avatar: FC<{ userId: string; size?: "s" | "m" }> = ({ userId, size = "m" }) => (
  <span className="avatar" data-size={size} title={userId} aria-hidden="true" style={{ "--avatar-hue": hue(userId) } as CSSProperties}>
    {initial(userId)}
  </span>
);
