// Run from the repository root. No third-party packages or production endpoint.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { workloadPresets } from '../../../frontend/assets/presets.js';

const baseline = '7688112e4a3b2fd0e47d52b3a896c51f8103a2e9';
const [mode, folder] = process.argv.slice(2);
assert(['collect', 'verify', 'export'].includes(mode) && folder, 'Use collect NEW_FOLDER, verify EXISTING_FOLDER or export EXISTING_FOLDER');
const collect = mode === 'collect';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const paths = ['src', 'include', 'third_party', 'CMakeLists.txt', 'frontend/assets/presets.js'];
assert.equal(git('diff', '--name-only', baseline, '--', ...paths), '');
assert.equal(git('ls-files', '--others', '--exclude-standard', '--', ...paths), '');
const file = name => path.join(folder, name);
const read = name => fs.readFileSync(file(name), 'utf8');
const json = obj => JSON.stringify(obj, null, 2) + '\n';
const sha = data => createHash('sha256').update(data).digest('hex');
const eq = assert.deepStrictEqual;
const records = [];
function save(name, data) {
    if (collect) fs.writeFileSync(file(name), data, {flag:'wx'});
    if (mode==='export' && name.endsWith('.csv') && read(name).replaceAll('\r\n','\n')!==data)
        fs.writeFileSync(file(name),data);
    eq(read(name).replaceAll('\r\n','\n'), data, name);
}
const near = (x, y) => assert(Number.isFinite(x) && Math.abs(x-y) <= 1e-12, x+' != '+y);
const sum = xs => xs.reduce((a,b) => a+b, 0);
const algorithms = {scheduling:['fcfs','sjf','rr','priority'],memory:['first_fit','best_fit','worst_fit'],paging:['fifo','lru','optimal']};
const scenarios = {A:'low', B:'moderate', C:'high', D:'mixed'};
const definitions = {};
const cases = [];
function add(group, scenario, module, algorithm, data, suffix='') {
    const id = [scenario, module, algorithm].join('_') + suffix;
    cases.push({id, group, scenario, module, body:{algorithm,...data}});
}
for (const [key, name] of Object.entries(scenarios)) {
    const {name:label,scheduling:s,memory:m,paging} = workloadPresets[name];
    const processes = s.processes.map(([pid,arrival,burst,priority])=>({pid,arrival,burst,priority}));
    const blocks = m.blocks.map(([id,size])=>({id,size}));
    const requests = m.requests.map(([pid,size])=>({pid,size}));
    const w = {name:label,scheduling:{processes,quantum:s.quantum},memory:{blocks,requests},paging};
    definitions[key] = w;
    for (const [module, list] of Object.entries(algorithms)) {
        for (const a of list) add('core',key,module,a,module==='scheduling' && a!=='rr' ? {processes} : w[module]);
    }
}
const high = definitions.C;
eq(high.scheduling.quantum,2);
eq(high.paging,{frame_count:3,references:[1,2,3,4,1,2,5,1,2,3,4,5]});
for(const q of [1,4,9]) add('supplement','C','scheduling','rr',{...high.scheduling,quantum:q},'_q'+q);
add('supplement','C','paging','fifo',{...high.paging,frame_count:4},'_f4');
eq(new Set(cases.map(c=>c.id)).size,44);
eq(new Set(cases.map(c=>JSON.stringify(c.body))).size,44);
const url = 'http://127.0.0.1:57348/api/';
const reqFile = c => 'raw/'+c.group+'/'+c.id+'.request.json';
const resFile = c => 'raw/'+c.group+'/'+c.id+'.response.json';
if (collect) {
    assert(!fs.existsSync(file('raw')), 'Choose a fresh output directory');
    const health = await fetch(url+'health',{redirect:'error',signal:AbortSignal.timeout(5000)});
    eq(health.status,200);
    const info = await health.json();
    eq(info.application,'OSFlow');
    eq(info.status,'ok');
    for (const dir of ['core','supplement']) fs.mkdirSync(file('raw/'+dir),{recursive:true});
    for(const c of cases) {
        const body = JSON.stringify(c.body);
        fs.writeFileSync(file(reqFile(c)),body,{flag:'wx'});
        const r = await fetch(url+c.module+'/run',{method:'POST',headers:{'Content-Type':'application/json'},
            body,redirect:'error',signal:AbortSignal.timeout(10000)});
        const raw = Buffer.from(await r.arrayBuffer());
        fs.writeFileSync(file(resFile(c)),raw,{flag:'wx'});
        records.push({id:c.id,status:r.status,request_sha256:sha(body),response_sha256:sha(raw)});
        console.log(c.id,r.status);
    }
    save('run.json',json({baseline,head:git('rev-parse','HEAD'),finishedUTC:new Date().toISOString(),health:info,records}));
}
const run = JSON.parse(read('run.json'));
eq(run.baseline,baseline);
eq(run.records.length,44);
for(const group of ['core','supplement']){
    const expected=cases.filter(c=>c.group===group).flatMap(c=>[reqFile(c),resFile(c)]).map(f=>path.basename(f));
    eq(fs.readdirSync(file('raw/'+group)).sort(),expected.sort());
}
save('workloads.json',json(definitions));

function cpu(input,r,s) {
    const jobs=new Map(input.processes.map(p=>[p.pid,p]));
    const times=new Map();
    let busy=0,idle=0,end=0;
    for(const t of r.timeline) {
        eq(t.start_time,end);
        end=t.end_time;
        const length=end-t.start_time;
        assert(length>0);
        eq(t.idle,t.pid===null);
        if(t.idle){idle+=length;continue}
        assert(t.start_time>=jobs.get(t.pid).arrival);
        if(input.quantum) assert(length<=input.quantum);
        busy+=length;
        const job=times.get(t.pid)??{start:t.start_time,duration:0};
        job.duration+=length;
        job.end=end;
        times.set(t.pid,job);
    }
    const n=jobs.size;
    eq(r.processes.length,n);
    eq(new Set(r.processes.map(p=>p.pid)).size,n);
    for(const p of r.processes){
        const t=times.get(p.pid);
        for(const [k,v] of Object.entries(jobs.get(p.pid))) eq(p[k],v);
        eq(t.duration,p.burst);
        eq(p.completion_time,t.end);
        eq(p.turnaround_time,t.end-p.arrival);
        eq(p.waiting_time,p.turnaround_time-p.burst);
        eq(p.response_time,t.start-p.arrival);
        assert(p.waiting_time>=p.response_time && p.response_time>=0);
    }
    for(const k of ['waiting_time','turnaround_time','response_time'])
        near(s['average_'+k],sum(r.processes.map(p=>p[k]))/n);
    eq([s.cpu_busy_time,s.cpu_idle_time,s.total_elapsed_time],[busy,idle,end]);
    eq(busy+idle,end);
    near(s.cpu_utilization,busy/end*100);
    near(s.throughput,n/end);
}

function memory(input,r,s){
    const blocks=input.blocks.map(b=>({...b,pid:null}));
    let ok=0,placed=0,reserved=0;
    eq(r.trace.length,input.requests.length);
    for(const [i,t] of r.trace.entries()){
        const {pid,size}=input.requests[i];
        eq([t.step_number,t.pid,t.requested_size],[i+1,pid,size]);
        const free=blocks.filter(b=>b.pid===null);
        const fits=free.filter(b=>b.size>=size);
        eq(t.success,fits.length>0);
        if(t.success){
            const block=fits.find(b=>b.id===t.assigned_block.id);
            assert(block);
            eq(t.assigned_block.size,block.size);
            eq(t.failure_reason,null);
            eq(t.internal_fragmentation,block.size-size);
            block.pid=pid;
            ok++;
            placed+=size;
            reserved+=block.size;
        }else{
            eq(t.assigned_block,null);
            eq(t.failure_reason,free.length?'insufficient_partition_capacity':'no_free_partitions');
        }
        eq(t.blocks,blocks);
    }
    eq(r.final_blocks,blocks);
    const total=sum(blocks.map(b=>b.size));
    eq([s.successful_request_count,s.failed_request_count],[ok,input.requests.length-ok]);
    eq([s.allocated_block_count,s.free_block_count],[ok,blocks.length-ok]);
    eq([s.total_memory_capacity,s.total_allocated_capacity,s.total_free_capacity],[total,reserved,total-reserved]);
    eq([s.total_placed_memory,s.total_internal_fragmentation],[placed,reserved-placed]);
    near(s.average_internal_fragmentation,ok?(reserved-placed)/ok:0);
    near(s.user_data_utilization,placed/total);
    near(s.reserved_partition_utilization,reserved/total);
}

function paging(input,r,s){
    const frames=Array(input.frame_count).fill(null);
    const n=input.references.length;
    eq(r.trace.length,n);
    eq(r.frame_count,input.frame_count);
    eq(r.references,input.references);
    let hits=0;
    for(const [i,t] of r.trace.entries()){
        const page=input.references[i];
        eq([t.step_number,t.requested_page,t.hit],[i+1,page,frames.includes(page)]);
        if(t.hit){
            hits++;
            eq([t.evicted_page,t.affected_frame],[null,null]);
        }else{
            const j=t.affected_frame;
            assert(Number.isInteger(j)&&j>=0&&j<frames.length);
            eq(t.evicted_page,frames[j]);
            eq(t.evicted_page===null,frames.includes(null));
            frames[j]=page;
        }
        eq(t.frames,frames);
        eq([t.cumulative_hits,t.cumulative_faults],[hits,i+1-hits]);
    }
    eq(r.final_frames,frames);
    eq([s.total_hits,s.total_faults,s.total_references],[hits,n-hits,n]);
    near(s.hit_ratio,hits/n);
    near(s.fault_ratio,(n-hits)/n);
    near(s.hit_ratio+s.fault_ratio,1);
}

const rows={scheduling:[],memory:[],paging:[]};
const all=new Map();
for(const [i,c] of cases.entries()){
    const {id,scenario,module,body,group}=c;
    const request=read(reqFile(c)), response=read(resFile(c));
    eq(run.records[i],{id,status:200,request_sha256:sha(request),response_sha256:sha(response)});
    eq(JSON.parse(request),body);
    const r=JSON.parse(response), s=r.summary;
    eq(r.algorithm,body.algorithm);
    assert(Object.values(s).every(Number.isFinite));
    try { ({scheduling:cpu,memory,paging})[module](body,r,s); }
    catch(e){console.error('Integrity error',id);throw e}
    const row={id,scenario,algorithm:r.algorithm,...s};
    if(module==='scheduling') Object.assign(row,{quantum:body.quantum??'',interval_count:r.timeline.length,processes:r.processes,timeline:r.timeline});
    if(module==='memory') Object.assign(row,{final_blocks:r.final_blocks,trace:r.trace});
    if(module==='paging') Object.assign(row,{frame_count:r.frame_count,references:r.references,final_frames:r.final_frames,trace:r.trace});
    if(group==='core') rows[module].push(row);
    all.set(id,row);
}
eq(Object.values(rows).map(a=>a.length),[16,12,12]);
function csv(name,items){
    const cols=Object.keys(items[0]);
    const field=x=>typeof x==='object'?'"'+JSON.stringify(x).replaceAll('"','""')+'"':String(x);
    const lines=items.map(row=>{
        eq(Object.keys(row),cols);
        return cols.map(k=>field(row[k])).join(',');
    });
    save(name+'_results.csv',[cols.join(','),...lines].join('\n')+'\n');
}
csv('cpu',rows.scheduling);
csv('memory',rows.memory);
csv('paging',rows.paging);
function differences(base,row,keys){
    const result={...row,source:row===base?'core':'supplement'};
    for(const k of keys){
        const d=row[k]-base[k];
        result[k+'_delta']=d;
        result[k+'_change_pct']=base[k]===0?'':100*d/base[k];
    }
    return result;
}
const rr=all.get('C_scheduling_rr');
const fields=['average_waiting_time','average_turnaround_time','average_response_time','cpu_utilization','throughput','interval_count'];
csv('optimization',[rr,...[1,4,9].map(q=>all.get('C_scheduling_rr_q'+q))].map(row=>{
    const out=differences(rr,row,fields);
    out.process_changes=row.processes.map(p=>{
        const base=rr.processes.find(x=>x.pid===p.pid);
        const diff={pid:p.pid};
        for(const k of ['completion_time','waiting_time','turnaround_time','response_time']){
            const d=p[k]-base[k];
            diff[k+'_delta']=d;
            diff[k+'_change_pct']=base[k]===0?null:100*d/base[k];
        }
        return diff;
    });
    return out;
}));
const fifo=all.get('C_paging_fifo');
csv('belady',[fifo,all.get('C_paging_fifo_f4')].map(r=>differences(fifo,r,['total_faults'])));
console.log('PASS: 16 CPU + 12 memory + 12 paging, 4 new supplementary cases. All 44 HTTP 200, input and SHA checks, identities, trace checks and five CSV comparisons passed.');
