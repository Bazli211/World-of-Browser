import page from './game.txt'
import {serve} from './service.mjs'
export {Rooms} from './service.mjs'
export default {fetch(request,env){return serve(request,env,page)}}
