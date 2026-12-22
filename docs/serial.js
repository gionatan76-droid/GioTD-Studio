import {parseLine} from './core.js';
export const DEVICE={usbVendorId:0xE4B2,usbProductId:0x0045,baudRate:115200};
export class TDSerial {
 constructor({onReading=()=>{},onRaw=()=>{},onDisconnect=()=>{}}={}){this.port=null;this.reader=null;this.task=null;this.connecting=false;this.stopping=false;this.onReading=onReading;this.onRaw=onRaw;this.onDisconnect=onDisconnect;this.buffer='';}
 get connected(){return !!this.port&&!this.stopping}
 async connect(filtered=true){if(this.port||this.connecting)return false;if(!globalThis.isSecureContext||!navigator.serial)throw Error('UNSUPPORTED');this.connecting=true;let p;try{p=await navigator.serial.requestPort(filtered?{filters:[{usbVendorId:DEVICE.usbVendorId,usbProductId:DEVICE.usbProductId}]}:{});await p.open({baudRate:DEVICE.baudRate,bufferSize:2048});this.port=p;this.stopping=false;this.buffer='';this.task=this.loop(p);return true}catch(e){try{if(p)await p.close()}catch{}throw e}finally{this.connecting=false}}
 async loop(p){let error=null;try{const decoder=new TextDecoder();while(!this.stopping&&p.readable){this.reader=p.readable.getReader();try{while(!this.stopping){const {value,done}=await this.reader.read();if(done)break;if(!value)continue;this.feed(decoder.decode(value,{stream:true}));}}finally{this.reader.releaseLock();this.reader=null}break}}catch(e){if(!this.stopping)error=e}finally{try{await p.close()}catch{}if(this.port===p)this.port=null;if(!this.stopping)this.onDisconnect(error);}}
 feed(chunk){this.buffer+=chunk;const lines=this.buffer.split(/\r\n|\n|\r/);this.buffer=lines.pop()||'';if(this.buffer.length>10000)this.buffer='';for(const line of lines){if(!line.trim())continue;this.onRaw(line.slice(0,500));const v=parseLine(line);if(v)this.onReading(v)}}
 async disconnect(){if(!this.port&&!this.task)return;this.stopping=true;try{await this.reader?.cancel()}catch{}try{await this.task}catch{}this.port=null;this.reader=null;this.task=null;this.stopping=false;this.buffer='';}
}
