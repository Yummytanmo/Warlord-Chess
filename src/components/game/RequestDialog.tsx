import type { ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { PlayerColor } from '@/types/game';
import { requestNames, type RequestKind } from '@/types/multiplayer';

const requests = {
  draw: ['和棋', '游戏将以平局结束。', '同意和棋'],
  undo: ['悔棋', '局面将回退到上一步。', '同意悔棋'],
  restart: ['重新开始游戏', '棋盘将被重置，双方保留当前武将。', '同意重新开始'],
  reselect: ['重新选择武将', '双方将返回武将选择阶段。', '同意重选'],
  swap: ['交换红黑方', '武将和准备状态不变。', '同意换边'],
} as const;

interface Props {
  classic?: boolean;
  kind: RequestKind;
  from?: PlayerColor;
  opponent: string;
  onRespond(accept: boolean): void;
}

function Prompt({ title, detail, children }: { title: string; detail: string; children: ReactNode }) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="sheet-shade" />
      <Dialog.Content className="ink-panel sheet confirm-sheet">
        <Dialog.Title className="brush">{title}</Dialog.Title>
        <Dialog.Description>{detail}</Dialog.Description>
        <footer>{children}</footer>
      </Dialog.Content>
    </Dialog.Portal>
  );
}

export function ConfirmAction({ children, title, detail, onConfirm, required = true }: {
  children: ReactNode; title: string; detail: string; onConfirm(): void; required?: boolean;
}) {
  if (!required) return <button type="button" onClick={onConfirm}>{children}</button>;
  return (
    <Dialog.Root>
      <Dialog.Trigger>{children}</Dialog.Trigger>
      <Prompt title={title + '？'} detail={detail}>
        <Dialog.Close className="plain">取消</Dialog.Close>
        <Dialog.Close className="primary" onClick={onConfirm}>确认{title}</Dialog.Close>
      </Prompt>
    </Dialog.Root>
  );
}

export function RequestDialog({ kind, from, opponent, onRespond, classic }: Props) {
  const [action, message, confirm] = requests[kind];
  const effect = classic && kind === 'swap' ? '准备状态不变。'
    : classic && kind === 'restart' ? '棋盘将被重置，红方先行。' : message;
  const side = kind === 'swap' && from ? (from === PlayerColor.RED ? '您将执红先手，' : '您将执黑后手，') : '';
  return (
    <Dialog.Root open onOpenChange={open => !open && onRespond(false)}>
      <Prompt title={requestNames[kind] + '请求'} detail={opponent + ' 请求' + action + '。同意后，' + side + effect}>
        <button className="plain" onClick={() => onRespond(false)}>拒绝</button>
        <button className="primary" onClick={() => onRespond(true)}>{confirm}</button>
      </Prompt>
    </Dialog.Root>
  );
}
