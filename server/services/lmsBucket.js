// Optional S3-compatible storage for R2 or S3. Only loaded by the server.
import {ApiError} from '../lib/llm.js';
let singleton;
export async function openBucket(){
  if(singleton)return singleton;
  const env=process.env;
  const Bucket=env.LMS_BUCKET, endpoint=env.LMS_STORAGE_ENDPOINT;
  if(!Bucket||!env.LMS_STORAGE_KEY||!env.LMS_STORAGE_SECRET||(endpoint&&!endpoint.startsWith('https://')))
    throw new ApiError(503,'Private video storage is not configured.');
  const sdk='@aws-sdk/client-s3',signer='@aws-sdk/s3-request-presigner';
  const [{S3Client,GetObjectCommand,PutObjectCommand,DeleteObjectCommand},{getSignedUrl}]=await Promise.all([
    import(sdk),import(signer)
  ]).catch(()=>{throw new ApiError(503,'Install the optional server storage packages first.')});
  const client=new S3Client({endpoint:endpoint||undefined,region:env.LMS_STORAGE_REGION||'auto',
    credentials:{accessKeyId:env.LMS_STORAGE_KEY,secretAccessKey:env.LMS_STORAGE_SECRET},
    requestChecksumCalculation:'WHEN_REQUIRED',responseChecksumValidation:'WHEN_REQUIRED'});
  singleton={
    put:(Key,ContentType,ContentLength)=>getSignedUrl(client,
      new PutObjectCommand({Bucket,Key,ContentType,ContentLength,IfNoneMatch:'*'}),
      {expiresIn:900,signableHeaders:new Set(['content-type','content-length','if-none-match'])}),
    remove:Key=>client.send(new DeleteObjectCommand({Bucket,Key})),
    read:Key=>getSignedUrl(client,new GetObjectCommand({Bucket,Key}),{expiresIn:3600}),
    async inspect(Key){
      try{
        const file=await client.send(new GetObjectCommand({Bucket,Key,Range:'bytes=0-11'}));
        if(file.ContentLength!==12){file.Body.destroy?.();throw Error()}
        return {bytes:Number(file.ContentRange?.split('/')[1]),mime:file.ContentType,
          head:Buffer.from(await file.Body.transformToByteArray())};
      }catch{throw new ApiError(409,'Cannot verify the uploaded object. Please retry.')}
    }
  };
  return singleton;
}
