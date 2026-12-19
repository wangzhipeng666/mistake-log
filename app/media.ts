export type Attachment = {src:string; key?:string; file?:Blob; thumb?:Blob};
export type Crop = {x:number;y:number;w:number;h:number};
export const frame:Crop = {x:0,y:0,w:1,h:1};
export const maxPhotos = 6;
export function makeJpeg(canvas:HTMLCanvasElement, quality=.92) {
  return new Promise<Blob>((resolve,reject)=>canvas.toBlob(
    b=>b?resolve(b):reject(new Error("图片无法处理，请换一张试试。")),"image/jpeg",quality));
}
export async function formatPhoto(photo:Blob|string, rotate=false,crop:Crop=frame):Promise<Attachment> {
  const img = new Image();
  const src = typeof photo==="string"?photo:URL.createObjectURL(photo);
  try {
    img.src=src;
    await img.decode();
    const w = img.naturalWidth * crop.w, h = img.naturalHeight * crop.h;
    const scale = Math.min(1,3840/Math.max(w,h),Math.sqrt(11000000/(w*h)));
    const canvas = document.createElement("canvas");
    async function render(size:number, thumb=false) {
      const cw=Math.max(1,Math.round(w*size)),ch=Math.max(1,Math.round(h*size));
      canvas.width = rotate?ch:cw;
      canvas.height = rotate?cw:ch;
      const ctx=canvas.getContext("2d",{alpha:false});
      if(!ctx) throw new Error();
      ctx.fillStyle="white";
      ctx.fillRect(0,0,canvas.width,canvas.height);
      if (rotate) {ctx.translate(ch,0);ctx.rotate(Math.PI/2);}
      ctx.imageSmoothingQuality="high";
      ctx.drawImage(img,img.naturalWidth*crop.x,img.naturalHeight*crop.y,w,h,0,0,cw,ch);
      let quality = thumb?.84:.94;
      let blob = await makeJpeg(canvas,quality);
      while(blob.size>(thumb?400*1024:5*1024*1024) && quality>.5){
        quality-=.1;blob=await makeJpeg(canvas,quality);
      }
      return blob;
    }
    const file=await render(scale);
    const thumb=await render(Math.min(scale,920/Math.max(w,h)),true);
    canvas.width=canvas.height=1;
    return {src:URL.createObjectURL(file),file,thumb};
  } catch {
    throw new Error("图片无法读取，请选择 JPG、PNG 或当前浏览器支持的图片。");
  } finally {
    if (typeof photo!=="string") URL.revokeObjectURL(src);
  }
}
