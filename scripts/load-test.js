import http from 'k6/http';
import {check,sleep} from 'k6';
export const options={stages:[{duration:'30s',target:100},{duration:'60s',target:250},{duration:'60s',target:500},{duration:'60s',target:1000},{duration:'30s',target:0}],thresholds:{http_req_failed:['rate<0.01'],http_req_duration:['p(95)<800']}};
export default function(){const base=__ENV.BASE_URL||'http://localhost:3000';const r=http.get(`${base}/api/store`);check(r,{'store responds 200':x=>x.status===200,'store has JSON':x=>(x.headers['Content-Type']||'').includes('application/json')});sleep(1)}
