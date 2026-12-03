# Demo-path numerical reference fixtures — #233

## Acceptance protocol (written before reference generation)

The reference document is `demo-path-fixtures.json` beside this report. It must record each input, independently calculated expected values, absolute/relative tolerances, units, and generation method. The generator must not import a project kernel or call an application random source. The consumer imports kernels only as systems under test. It fails on a missing fixture, missing export, nonfinite value, wrong array length, or tolerance breach.

The reproducible consumer below is documentation, not product code. Save the fenced JavaScript as `.crew/check-demo-fixtures.mjs` in this checkout and run it with Node. Its default fixture path is relative to the checkout root. `KERNEL_ROOT` must explicitly select the directory containing the kernel folders; this avoids silently testing frozen Discovery code while claiming product verification. `NEGATIVE_CONTROL=1` deliberately corrupts the first expected mean and must fail.

```javascript
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
assert.ok(process.env.KERNEL_ROOT, 'Set KERNEL_ROOT explicitly');
const data = JSON.parse(await readFile('docs/research/demo-path-fixtures.json', 'utf8'));
assert.equal(data.schema, 'statum-demo-reference/v1');
assert.ok(data.cases.length >= 20);
if (process.env.NEGATIVE_CONTROL === '1') data.cases[0].expected.mean += 0.1;
let compared = 0;
function compare(actual, expected, tolerance, path) {
  if (typeof expected === 'number') {
    assert.ok(Number.isFinite(actual), path + ': nonfinite/missing actual');
    const error = Math.abs(actual - expected);
    const limit = tolerance.absolute + tolerance.relative * Math.abs(expected);
    assert.ok(error <= limit, `${path}: ${actual} != ${expected}; error ${error} > ${limit}`);
    compared++;
  } else if (Array.isArray(expected)) {
    const values = Array.from(actual);
    assert.equal(values.length, expected.length, path + ': array length');
    expected.forEach((value, i) => compare(values[i], value, tolerance, `${path}[${i}]`));
  } else {
    assert.ok(actual && typeof actual === 'object', path + ': missing object');
    for (const [key, value] of Object.entries(expected)) compare(actual[key], value, tolerance, path + '.' + key);
  }
}
const modules = new Map();
for (const c of data.cases) {
  assert.ok(c.method && c.units && c.tolerance);
  assert.ok(c.tolerance.absolute >= 0 && c.tolerance.relative >= 0);
  assert.match(c.kernel, /^[a-z0-9-]+$/);
  if (!modules.has(c.kernel)) modules.set(c.kernel, await import(pathToFileURL(resolve(process.env.KERNEL_ROOT, c.kernel, 'kernel.mjs'))));
  const k = modules.get(c.kernel);
  let result;
  if (c.adapter === 'law') {
    const law = k.lawFor(c.input.params);
    result = { mean: law.mean, variance: law.variance,
      cdf: c.input.x.map(x => law.cdf(x)), pdf: c.input.x.map(x => law.pdf(x)) };
  } else if (c.adapter === 'prefix') {
    result = k.runningMeans({ draw: (_seed, _stream, i) => c.input.draws[i - 1] }, c.input.draws.length, 7, 1);
  } else if (c.adapter === 'ridge') {
    result = k.ridgeSums({ mean: 0, sd: 1, draw: (_seed, _stream, i) => i + 1 }, c.input.n, c.input.R, 7);
  } else {
    assert.equal(c.adapter, 'call');
    assert.equal(typeof k[c.fn], 'function', c.id + ': missing export');
    result = k[c.fn](...c.input.args);
  }
  compare(result, c.expected, c.tolerance, c.id);
}
console.log(JSON.stringify({ cases: data.cases.length, compared, kernels: [...modules.keys()], node: process.version }));
```

## Scope, sources and independence

**Fact:** the build plan at main e77ba18 names Lecture 10, Distribution Explorer, LLN corridor, CLT ridge, variance divisors and interval coverage. The fixture manifest covers the four numerical kernels used by these stations: lecture-distribution-explorer, lecture-limit-theorems, lecture-estimation-intervals and lecture-sampling-goodness-of-fit. Lecture navigation, journal/export and rendering are separate E2E concerns; the fixtures do not assert them. The consumer's adapter names describe a numeric boundary, not a product API decision.

**Fact:** expected values use hand-enumerated samples, closed-form integrals and exact integer probability sums. The generator below imports no kernel, fixture RNG, application output or third-party package. It uses Node.js v24.15.0 / ECMAScript binary64 elementary functions and BigInt integers. This is an independent implementation, not arbitrary-precision interval arithmetic or certification of all floating-point inputs. The fixed sample-array witnesses are explicit synthetic observations; the separate seed-7 aggregate coverage witness instead regenerates the declared counter mapping with BigInt modular arithmetic, then uses independent interval mathematics. Injected prefix/ridge traces test summation and normalization; they are deliberately not an i.i.d. convergence experiment.

Source definitions and derivations:

- [NIST exponential model](https://www.itl.nist.gov/div898/handbook/apr/section1/apr161.htm): distinguish rate lambda from scale; the exponential fixture uses rate 2.
- [NIST normal distribution](https://www.itl.nist.gov/div898/handbook/eda/section3/eda3661.htm): normal-centre symmetry and normalized density. Variance, not standard deviation, is 4 in N(3,4).
- [NIST Student distribution](https://www.itl.nist.gov/div898/handbook/eda/section3/eda3664.htm): integrate its df=2 density to obtain F(t)=1/2+t/(2*sqrt(t*t+2)); algebraic inversion gives the critical value used for sample [1,2,3]. No project quantile is used to generate it.
- [NIST chi-square distribution](https://www.itl.nist.gov/div898/handbook/eda/section3/eda3666.htm): at df=2 the CDF is 1-exp(-x/2), giving an elementary inverse for the variance interval.
- Hand derivations: uniform moments by polynomial integration; the four-uniform cross-section at 3/2 and 5/2 is exactly 23/48; sample variance on [1,2,3,4] uses centred squares totalling 5. The coverage witness independently evaluates the declared fixture-mix32-v1 mapping with BigInt arithmetic, integrates the normal density by Simpson quadrature and bisection, uses the analytic Student df=2 inverse, and computes variance by Welford updates. It does not import the application RNG or special functions. This checks one fixed counter mapping, not RNG independence. Exact binomial bands enumerate integer weights C(R,k)*19^k over denominator 20^R and compare tail mass using integer inequalities. The generator spells out each calculation.

**Assumptions / conventions:** all observations here are dimensionless, so sample means, variances and density units are dimensionless too; no physical unit is inferred for real datasets. The L10 histogram fixture uses the project's declared all-ties support expansion and inclusive final bin; that is a documented convention, not a universal density definition. The invalid printed L10 goodness-of-fit tables are excluded, consistently with [the source audit](lecture-worked-examples-audit.md). The fixtures do not claim strict monotone Monte Carlo distances, exact 95% observed coverage for every seed, or CLT applicability for Cauchy data.

## Tolerances

**Fact:** each case declares its own tolerance, fixed before comparison. The acceptance rule is abs(actual-expected) <= absolute + relative*abs(expected), applied to finite full-precision values rather than UI strings. Most anchors use absolute=relative=1e-12 to allow binary64 evaluation-order effects while detecting endpoint/divisor errors. The analytically inverted t/chi-square intervals use absolute=1e-8, relative=1e-10 to allow the existing numerical inverse solver's error; the threshold was selected before the first run and was not widened. Integer binomial-count bands use exact equality (both tolerances zero). These tolerances address these named inputs only, not the entire numerical domain.

## Offline generator

Save this second JavaScript block as .crew/generate-demo-fixtures.mjs and run it from the repository root. It rewrites only the research JSON document. No network, secrets, browser or package installation is needed. Then use the first block as the fixture consumer. KERNEL_ROOT selects the kernel directory explicitly; on the frozen baseline set it to the absolute spikes directory. After #228, set it to the directory that contains the migrated product kernel folders, and adapt only the import map if their public numeric boundary changes.

```javascript
import { writeFile } from 'node:fs/promises';
const cases = [];
const names = { d: 'lecture-distribution-explorer', l: 'lecture-limit-theorems', e: 'lecture-estimation-intervals', s: 'lecture-sampling-goodness-of-fit' };
const tol = { absolute: 1e-12, relative: 1e-12 };
function add(id, kernel, adapter, input, expected, method, units = 'dimensionless synthetic examples', tolerance = tol, fn) {
  cases.push({ id, kernel: names[kernel], adapter, ...(fn ? { fn } : {}), input, expected, tolerance, units, method });
}
function call(id, kernel, fn, args, expected, method, tolerance = tol) {
  add(id, kernel, 'call', { args }, expected, method, undefined, tolerance, fn);
}
add('distribution-uniform', 'd', 'law', { params: { law: 1, lo: -2, hi: 4 }, x: [-3, -1, 1, 5] },
  { mean: 1, variance: 3, cdf: [0, 1/6, 1/2, 1], pdf: [0, 1/6, 1/6, 0] }, 'Integrate the constant density 1/6 over [-2,4]; moments by polynomial integration.');
add('distribution-exponential-rate-2', 'd', 'law', { params: { law: 2, lambda: 2 }, x: [-1, 0, .5, 1] },
  { mean: .5, variance: .25, cdf: [0,0,1-Math.exp(-1),1-Math.exp(-2)], pdf: [0,2,2*Math.exp(-1),2*Math.exp(-2)] }, 'NIST exponential: rate lambda, F=1-exp(-lambda*x), mean=1/lambda, variance=1/lambda^2.');
add('distribution-normal-centre', 'd', 'law', { params: { law: 0, a: 3, sigma: 2 }, x: [3] },
  { mean: 3, variance: 4, cdf: [.5], pdf: [1/(2*Math.sqrt(2*Math.PI))] }, 'Symmetry of N(3,4) and normalized normal density at its centre.');
for (const [n, eps, answer] of [[100,.5,.04],[4,.25,1],[25,.4,.25]]) call('chebyshev-'+n, 'l', 'chebyshevBound', [1,n,eps], answer, 'Chebyshev: min(1, variance/(n*epsilon^2)); variance=1.');
add('lln-prefix-linear', 'l', 'prefix', { draws: [1,2,3,4] }, { ns: [1,2,3,4], paths: [[1,1.5,2,2.5]] }, 'Hand-added prefix sums [1,3,6,10] divided by [1,2,3,4]. Injected deterministic draw trace, not a stochastic convergence claim.');
add('lln-prefix-alternating', 'l', 'prefix', { draws: [1,-1,1,-1] }, { ns: [1,2,3,4], paths: [[1,0,1/3,0]] }, 'Hand-added prefix sums [1,0,1,0].');
add('clt-standardization-ridge', 'l', 'ridge', { n: 3, R: 3 }, [[1,2,3],[Math.sqrt(2),2*Math.sqrt(2),3*Math.sqrt(2)],[Math.sqrt(3),2*Math.sqrt(3),3*Math.sqrt(3)]], 'Injected path r repeats value r+1, with declared centre=0 and scale=1; standardized sum is sqrt(n)*(r+1). Arithmetic witness, not i.i.d. random paths or a proof of CLT.');
for (const [x,m,v] of [[.5,2,.5],[1.5,2,.5],[1.5,4,23/48],[2.5,4,23/48]]) call('convolution-pdf-'+m+'-'+x, 'l', 'irwinHallPdf', [x,m], v, 'Independent uniform-sum slice volumes: triangular density for m=2; exact rational 23/48 for m=4 at 3/2 and 5/2.');
call('convolution-cdf-midpoint','l','irwinHallCdf',[2,4],.5,'Reflection symmetry of the sum of four U(0,1) variables.');
for (const n of [1,2,10]) {
  const fact = k => { let r=1n; for(let j=2n;j<=BigInt(k);j++)r*=j; return r; };
  const denominator = fact(n);
  let numerator=0n; for(let k=0;k<=n;k++) numerator += BigInt(n)**BigInt(k)*(denominator/fact(k));
  call('poisson-lemma-finite-'+n,'l','poissonLemmaSum',[n],Math.exp(-n)*Number(numerator)/Number(denominator),'Exact BigInt numerator of sum(k=0..n,n^k/k!), then multiply by exp(-n). Finite inclusive tail, not the 1/2 limit.');
}
call('sample-mean','e','mean',[[1,2,3,4]],2.5,'Exact arithmetic on four integer observations.');
call('sample-squared-deviations','e','sumSquares',[[1,2,3,4]],5,'Squared centred values: 9/4+1/4+1/4+9/4.');
call('sample-variance-n','e','variance',[[1,2,3,4],'n'],1.25,'Sum of squared deviations 5, divide by n=4.');
call('sample-variance-n-minus-1','e','variance',[[1,2,3,4],'n-1'],5/3,'Sum of squared deviations 5, divide by n-1=3.');
call('normal-estimator-risk','e','oracles',[5,4,0],{mean:{bias:0,variance:.8,mse:.8},'var-n-1':{bias:0,variance:8,mse:8},'var-n':{bias:-.8,variance:5.12,mse:5.76}},'Normal fourth central moment 3*sigma^4, n=5, sigma^2=4; exact risk identities independently evaluated as rational constants.');
call('skewed-estimator-risk','e','oracles',[5,4,6],{mean:{bias:0,variance:.8,mse:.8},'var-n-1':{bias:0,variance:27.2,mse:27.2},'var-n':{bias:-.8,variance:17.408,mse:18.048}},'Exponential excess kurtosis=6: Var(s^2)=sigma^4*(2/(n-1)+6/n); MSE=variance+bias^2.');
const gamma=.95, u=gamma, tq=u*Math.sqrt(2/(1-u*u));
call('student-interval-df2','e','tMeanInterval',[[1,2,3],gamma],{lower:2-tq/Math.sqrt(3),upper:2+tq/Math.sqrt(3),estimate:2,critical:tq,df:2},'Integrate Student t density at df=2: F(t)=1/2+t/(2*sqrt(t^2+2)); invert analytically. Sample [1,2,3] has mean 2 and corrected variance 1.',{absolute:1e-8,relative:1e-10});
const loQ=-2*Math.log((1+gamma)/2), hiQ=-2*Math.log((1-gamma)/2);
call('variance-interval-df2','e','chiSquareVarianceInterval',[[1,2,3],gamma],{lower:2/hiQ,upper:2/loQ,estimate:1,critical:[loQ,hiQ],df:2},'Chi-square(df=2) is exponential with scale 2: Q(p)=-2*ln(1-p); exact normal-sample variance pivot. This is not an exact interval for skewed data.',{absolute:1e-8,relative:1e-10});
function exactBand(R) {
  const choose=(n,k)=>{let x=1n; for(let i=1;i<=k;i++)x=x*BigInt(n-i+1)/BigInt(i); return x;};
  const weights=Array.from({length:R+1},(_,k)=>choose(R,k)*19n**BigInt(k));
  const den=20n**BigInt(R); let lo=0, hi=R, tail=0n;
  while((tail+weights[lo])*2000n<=den)tail+=weights[lo++];
  tail=0n; while((tail+weights[hi])*2000n<=den)tail+=weights[hi--];
  return {lo,hi};
}
for(const R of [100,1000])call('coverage-count-band-'+R,'e','acceptanceBand',[R,.95,.001],exactBand(R),'Exact BigInt enumeration of Binomial(R,19/20) masses with denominator 20^R. Each excluded tail <=1/2000 (0.0005); inclusive integer hit-count acceptance region.',{absolute:0,relative:0});
call('coverage-zero-boundary','e','acceptanceBand',[100,0,.001],{lo:0,hi:0},'Degenerate binomial distribution p=0.',{absolute:0,relative:0});
call('coverage-one-boundary','e','acceptanceBand',[100,1,.001],{lo:100,hi:100},'Degenerate binomial distribution p=1.',{absolute:0,relative:0});
call('lecture10-ties-ecdf','s','ecdf',[[0,0,1,2]],{x:[0,1,2],y:[.5,.75,1]},'Enumerate counts <= x, retaining one right-continuous jump per distinct value.');
call('lecture10-histogram-endpoint','s','frequencyTable',[[0,0,1,2],2],{edges:[0,1,2],h:1,counts:[2,2],freq:[.5,.5],height:[.5,.5],area:1},'Hand membership: bins [0,1) and [1,2], final endpoint included.');
call('lecture10-all-ties','s','frequencyTable',[[2,2,2,2],2],{edges:[1.5,2,2.5],h:.5,counts:[0,4],freq:[0,1],height:[0,2],area:1},'Declared all-ties convention: one-unit support centred on 2, two half-width bins. This support expansion is a project convention, not a probability theorem.');
// Independent integer implementation of the declared fixture-mix32-v1 mapping.
// BigInt modular arithmetic replaces the application's imul/signed-bitwise path.
const mask=0xffffffffn;
function mixBig(x) { x &= mask; x=((x^(x>>16n))*0x7feb352dn)&mask; x=((x^(x>>15n))*0x846ca68bn)&mask; return (x^(x>>16n))&mask; }
function drawWord(seed, stream, index) { return mixBig(BigInt(seed)^mixBig(BigInt(stream)+0x9e3779b9n)^mixBig(BigInt(index)+0x85ebca6bn)^0x4611n); }
// Integrate the standard normal density directly, then bisect; no project special functions.
function normalIntegral(z) { const N=4096,h=z/N; let sum=1+Math.exp(-z*z/2); for(let j=1;j<N;j++)sum+=(j%2?4:2)*Math.exp(-((j*h)**2)/2); return .5+sum*h/(3*Math.sqrt(2*Math.PI)); }
let left=0,right=4; for(let i=0;i<60;i++){const mid=(left+right)/2;if(normalIntegral(mid)<.975)left=mid;else right=mid;}
const z975=(left+right)/2;
const coverageInput={n:3,R:1000,gamma:.95,law:1,mu:0,sigma:1,target:'mean',seed:7};
const coverageRef=[{hits:0,R:1000,coverage:0,meanWidth:0},{hits:0,R:1000,coverage:0,meanWidth:0}];
let nearestEndpoint=Infinity;
for(let r=0;r<1000;r++) {
  let average=0,m2=0;
  for(let i=0;i<3;i++) {const u=(Number(drawWord(7,103,r*4096+i))+.5)/2**32; const x=-Math.log1p(-u)-1; const delta=x-average; average+=delta/(i+1); m2+=delta*(x-average);}
  const se=Math.sqrt((m2/2)/3);
  for(const [j,q] of [z975,tq].entries()) {const half=q*se; if(average-half<=0&&0<=average+half)coverageRef[j].hits++; coverageRef[j].meanWidth+=2*half/1000; nearestEndpoint=Math.min(nearestEndpoint,Math.abs(average-half),Math.abs(average+half));}
}
for(const item of coverageRef)item.coverage=item.hits/1000;
call('observed-coverage-skewed-seed7','e','coverageAt',[coverageInput],coverageRef,'Independent BigInt fixture-mix32-v1 counter evaluation (namespace 0x4611, stream 103, stride 4096), exponential inverse CDF, Welford variance, independent Simpson normal integral/bisection and analytic df=2 Student quantile. Method order: normal approximation, Student t. Skewed law violates exact normal-sample t coverage assumptions. Nearest interval endpoint to truth: '+nearestEndpoint,{absolute:1e-8,relative:1e-10});
const document={schema:'statum-demo-reference/v1',provenance:{date:'2026-12-03',tool:'Node.js',version:process.version,arithmetic:'ECMAScript binary64 Math; exact BigInt probability sums and independent modular counter evaluation; Simpson normal integration/bisection; not interval arithmetic.',baseline:'e77ba18',independence:'Generator imports only node:fs/promises; no project kernel/RNG import, recorded application output, network service, or external package. The declared fixture counter mapping is independently evaluated in BigInt for one aggregate coverage witness.',purpose:'Numerical reference anchors and one seed-specific aggregate coverage witness, not certification of every parameter, random-source independence, or complete Monte Carlo trajectories.'},cases};
await writeFile('docs/research/demo-path-fixtures.json',JSON.stringify(document,null,2)+'\n');
console.log(JSON.stringify({generated:cases.length,tool:process.version}));

```

## Results and integration boundary

**Fact (2026-12-03):** at frozen baseline e77ba18, on Windows 11 / Node v24.15.0, all **33 cases / 137 numeric comparisons across four kernels passed**. Before data generation the consumer failed with ENOENT, so missing fixtures cannot produce a vacuous pass. Setting NEGATIVE_CONTROL=1 failed on distribution-uniform.mean (1 versus deliberately corrupted 1.1). Repeated offline generation produced byte-identical JSON, SHA-256 **133e7934c1e7ada5b039d7b87b1eac879aab5582afba4e99df421a1c93e3383f**. Per-case inputs, expected outputs, calculation methods, units and tolerances are in [the JSON document](demo-path-fixtures.json).

**Fact:** the full crew check was invoked. It reports green=true, verified=false because web/package.json, web/tsconfig.json and product acceptance tests are absent before #228; web-lint, web-types, web-test, acceptance, web-build and web-e2e were all skipped. The explicitly executed numeric consumer above is the evidence for these reference anchors. This is not a passing product test suite or a substitute for required CI once the product exists.

**Remaining integration:** #228 has not yet established web/. No product test files or protected configuration are in #233's allowed docs/research scope. Kernel test owners can read this JSON directly and execute the same assertions against the moved modules. Such product/CI wiring remains unverified here. The reference data is ready for it; claiming already-integrated web tests would be false.

**Fact — observed coverage witness:** n=3, R=1000, gamma=0.95, shifted exponential law with mean 0 / standard deviation 1, seed 7: the independent calculation gives 744 hits for the normal approximation and 880 for Student t, with mean widths recorded in JSON. Skewed exponential observations violate the normal-data assumption for exact Student coverage, so neither observed rate is required to equal 0.95. Repeating the independent normal integral with 8192 rather than 4096 Simpson subdivisions left both hit counts unchanged and changed mean width by at most 5.10702591327572e-15. The closest reference interval endpoint is about 0.001068 from the true mean, well away from numerical comparison tolerance. The nominal level and model assumptions are inputs and documented context; no UI readout validation is claimed.

## Position

Use the independent anchors as a compact numerical regression layer under the browser demo. Keep explicit seed replay/E2E and finite-sample coverage studies as separate checks: these analytical fixtures neither validate RNG independence nor certify Worker cancellation, UI formula rendering, saved-record provenance or every station preset. Preserve the source audit's invalid-example exclusions and keep the research baseline distinct from the future product run. No kernel, frozen spike, contract, shared plan or CI file was changed.
