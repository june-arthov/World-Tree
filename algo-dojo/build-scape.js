#!/usr/bin/env node
/* algo-dojo/build-scape.js — distill labuladong's algorithm FRAMEWORKS (not the 1000
 * solutions) into a walkable training scape for the Hero Academy. Faithful to his thesis:
 * learn the pattern/思维, 举一反三. Emits public/noda/algo-dojo-scape.json (Noda shape),
 * reachable in /egg via the Algorithm Dojo portal. Source studied:
 * github.com/jiajunhua/labuladong-fucking-algorithm
 */
const fs = require('fs'), path = require('path');
const N = (id, title, color, shape, size, loc, notes, code) =>
  ({ id, title, color, shape, size, opacity:1, imageUrl:'', notes, code: code || undefined, pageUrl:'https://xibudojo.com/',
     location:{ x:loc[0], y:loc[1], z:loc[2], relativeTo:'Origin' }, collapsed:false });

const C = -3.6;  // cluster centre z
const nodes = [
  N('algo','⚔ Algorithm Dojo','#6effa0','Star',2.0,[0,2.6,C],
    "labuladong's way: practicing problems cultivates THINKING — learn the framework, not the trick. 举一反三: one pattern solves many problems. Walk the katas around me."),
  // the core frameworks (the 套路) — each note is the reusable template
  N('sliding-window','Sliding Window','#5fb8c9','Ball',1.1,[-2.4,3.2,C-0.2],
    "Two pointers form a window [l,r). Expand r to include; while window valid/over, shrink l. Update the answer at the right moment. One template for substring/subarray problems.",
    "l=0\nfor r in 0..n:\n  add(s[r])\n  while over: remove(s[l++])\n  best = max(best, r-l+1)"),
  N('binary-search','Binary Search','#6ec0ff','Diamond',1.1,[ 2.4,3.2,C-0.2],
    "Search space halving. Master the boundaries: while(l<=r), mid=l+(r-l)/2. Decide: exact, leftmost, or rightmost? The bug is always in <= vs < and l=mid+1 vs r=mid.",
    "l=0; r=n-1\nwhile l<=r:\n  m=l+(r-l)/2\n  if a[m]==t: return m\n  a[m]<t ? l=m+1 : r=m-1"),
  N('two-pointers','Two Pointers','#9fe8ff','Cylinder',1.0,[-3.0,2.2,C],
    "Fast/slow (cycle detection, find middle, remove dupes) · Left/right (sorted pair-sum, palindrome, reverse). Pick the pair by what the data gives you.",
    "slow=fast=head\nwhile fast and fast.next:\n  slow=slow.next\n  fast=fast.next.next\n  if slow==fast: cycle"),
  N('dfs-backtrack','DFS / Backtracking','#b59cff','Tetra',1.2,[-1.5,1.5,C+0.2],
    "The decision tree: result · path · choice-list · end-condition. for(choice in choices){ make → recurse → undo }. All permutation/combination/subset problems are this one frame.",
    "def bt(path, choices):\n  if end: res.add(path); return\n  for c in choices:\n    path.add(c); bt(path, next)\n    path.pop()  # undo"),
  N('bfs','BFS','#ffa64d','Box',1.1,[1.5,1.5,C+0.2],
    "Queue, level by level. Shortest path in an unweighted graph/grid. Track visited. Count levels for distance. Sibling of DFS — breadth where DFS goes depth.",
    "q=[start]; seen={start}\nwhile q:\n  node=q.pop_front()\n  for nb in adj(node):\n    if nb not seen: seen.add(nb); q.push(nb)"),
  N('dynamic-programming','Dynamic Programming','#F5BE4F','Star',1.4,[0,1.4,C-0.4],
    "Overlapping subproblems + optimal substructure. Frame: 1) state, 2) choices, 3) dp definition, 4) transition, 5) base case. Top-down memo OR bottom-up table — same recurrence.",
    "dp[0]=base\nfor i in 1..n:\n  dp[i]=best(dp[i-1], dp[i-2]+x)\nreturn dp[n]"),
  N('linked-list','Linked List','#9be86a','Cylinder',1.0,[ 3.0,2.2,C],
    "Dummy head kills edge cases. Two-pointer tricks: nth-from-end, middle, cycle. Reverse: iterate with prev/cur/next, or recurse. Draw the pointers before you code.",
    "dummy=Node(); dummy.next=head\nprev=dummy\n# rewire prev.next ...\nreturn dummy.next"),
  N('binary-tree','Binary Tree','#7fe0c0','Tetra',1.1,[-1.2,3.6,C-0.4],
    "The traverse frame: pre/in/post-order = where you put the work. Ask one question: 'what does THIS node need to do?' then trust recursion for the rest. Most tree problems collapse to that.",
    "def tr(node):\n  if not node: return\n  tr(node.left)\n  visit(node)   # inorder\n  tr(node.right)"),
  N('monotonic','Monotonic Stack/Queue','#e0a86a','Box',1.0,[1.2,3.6,C-0.4],
    "Monotonic stack → next-greater/smaller element in O(n). Monotonic deque → sliding-window maximum. Keep the stack/queue ordered; pop what can never be the answer.",
    "st=[]\nfor i in 0..n:\n  while st and a[st.top]<a[i]:\n    ans[st.pop()]=i\n  st.push(i)"),
];
const L = (from,to,title,color,curve) => ({ from, to, title, color:color||'#6effa0', shape:'Solid', size:1, curve:curve||'None', trail:'None' });
const links = [
  L('algo','sliding-window','kata'), L('algo','binary-search','kata'), L('algo','two-pointers','kata'),
  L('algo','dfs-backtrack','kata'), L('algo','bfs','kata'), L('algo','dynamic-programming','kata','#6effa0','CUp'),
  L('algo','linked-list','kata'), L('algo','binary-tree','kata'), L('algo','monotonic','kata'),
  // kinship between patterns (举一反三)
  L('two-pointers','sliding-window','window is 2 pointers','#5fb8c9','SUp'),
  L('dfs-backtrack','bfs','depth ⟷ breadth','#ffa64d','SDown'),
  L('dfs-backtrack','dynamic-programming','memoize the tree','#F5BE4F','CDown'),
  L('two-pointers','linked-list','fast/slow','#9be86a'),
  L('binary-tree','dfs-backtrack','tree = recursion','#b59cff'),
  L('monotonic','sliding-window','window max','#e0a86a'),
];

// consistency (Archimedes)
var ids={}, errs=[]; nodes.forEach(n=>{ if(ids[n.id])errs.push('dup '+n.id); ids[n.id]=1; });
links.forEach((l,k)=>{ if(!ids[l.from])errs.push('link#'+k+' from '+l.from); if(!ids[l.to])errs.push('link#'+k+' to '+l.to); });
if(errs.length){ errs.forEach(e=>console.error('  ✗ '+e)); process.exit(1); }

const out = path.join(__dirname,'..','public','noda','algo-dojo-scape.json');
fs.writeFileSync(out, JSON.stringify({ name:'Algorithm Dojo', generated:'distilled-from-labuladong', nodes, links }, null, 2));
console.log('⚔ algo-dojo scape — '+nodes.length+' patterns, '+links.length+' links → '+out);
