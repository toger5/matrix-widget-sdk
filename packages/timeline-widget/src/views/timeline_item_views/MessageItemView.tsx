import "./MessageItemView.css";

import type { FC } from "react";

import type { MessageItem } from "../../timeline/viewModel";
import { Message } from "./Message";

/** A message, with its latest edit. The look is `Message.css` (shared with the thread views). */
export const MessageItemView: FC<{ item: MessageItem }> = ({ item }) => <Message message={item} />;
