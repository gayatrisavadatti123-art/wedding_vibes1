export async function api(path, options={}){
  const response=await fetch("/api"+path,{...options,credentials:"same-origin",headers:options.body instanceof FormData?options.headers:{ "Content-Type":"application/json",...options.headers}});
  const result=await response.json().catch(()=>({}));
  if(!response.ok){const error=new Error(typeof result.detail==="string"?result.detail:"REQUEST_FAILED");error.status=response.status;throw error}
  return result;
}
export function json(method,data){return {method,body:JSON.stringify(data)}}
