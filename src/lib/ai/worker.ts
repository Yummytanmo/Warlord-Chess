import { restoreGame } from '../multiplayer/snapshot';
import { chooseAction } from './search';
import type { SearchRequest } from './settings';

self.onmessage = ({ data }: MessageEvent<SearchRequest>) => {
  self.postMessage(chooseAction(restoreGame(data.snapshot), data.difficulty));
};
