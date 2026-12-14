import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { requestNames, type RequestKind } from '@/types/multiplayer';

const requests = {
  draw: ['和棋', '游戏将以平局结束。', '同意和棋'],
  undo: ['悔棋', '局面将回退到上一步。', '同意悔棋'],
  restart: ['重新开始游戏', '棋盘将被重置，双方保留当前武将。', '同意重新开始'],
  reselect: ['重新选择武将', '双方将返回武将选择阶段。', '同意重选'],
} as const;

interface Props {
  kind: RequestKind;
  opponent: string;
  onRespond(accept: boolean): void;
}

export function RequestDialog({ kind, opponent, onRespond }: Props) {
  const [action, effect, confirm] = requests[kind];
  return (
    <Dialog open onOpenChange={open => !open && onRespond(false)}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{requestNames[kind]}请求</DialogTitle>
          <DialogDescription>{opponent} 请求{action}。如果同意，{effect}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex gap-2">
          <Button variant="outline" onClick={() => onRespond(false)}>拒绝</Button>
          <Button onClick={() => onRespond(true)}>{confirm}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
