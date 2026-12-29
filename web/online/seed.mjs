// Files the engine reads while it loads, so this must be imported first.
import FILES from 'virtual:files';
import { seed } from './shim/fs.mjs';
seed(FILES);
