import agent from './index.mjs';
import {example} from './demo.mjs';
export default {fetch:request=>example(request,agent.fetch)};
