---
layout: page
title: knowledge graph
permalink: /graph/
description: how everything on this site connects. generated from the site itself on every build.
nav: false
---

<div id="site-graph" data-src="{{ '/assets/json/site-graph.json' | relative_url }}">
  <div class="sg-toolbar">
    <input type="search" class="sg-search form-control" placeholder="search nodes…" aria-label="Search nodes" list="sg-titles">
    <datalist id="sg-titles"></datalist>
    <div class="sg-legend" role="group" aria-label="Show node types"></div>
  </div>
  <div class="sg-body">
    <svg class="sg-canvas" role="img" aria-label="Force-directed graph of site pages, tags and categories"></svg>
    <aside class="sg-panel" aria-live="polite">
      <p class="sg-hint">Hover a node to see its neighbours. Click to pin it here. Drag to rearrange, scroll to zoom.</p>
    </aside>
  </div>
  <noscript><p>This page needs JavaScript. The raw data is at <a href="{{ '/assets/json/site-graph.json' | relative_url }}">site-graph.json</a>.</p></noscript>
</div>

<script src="{{ site.third_party_libraries.d3.url.js }}" integrity="{{ site.third_party_libraries.d3.integrity.js }}" crossorigin="anonymous"></script>
<script defer src="{{ '/assets/js/site-graph.js' | relative_url | bust_file_cache }}"></script>

<style>
  #site-graph { --sg-post: #e4572e; --sg-eigenlucy: #b5179e; --sg-project: #2a9d8f; --sg-news: #e9c46a; --sg-page: #6c8ebf; --sg-tag: #8d99ae; --sg-category: #7b2cbf; }
  .sg-toolbar { display: flex; flex-wrap: wrap; gap: .5rem 1rem; align-items: center; margin-bottom: .5rem; }
  .sg-search { max-width: 16rem; background: var(--global-bg-color); color: var(--global-text-color); border-color: var(--global-divider-color); }
  .sg-legend { display: flex; flex-wrap: wrap; gap: .35rem; }
  .sg-chip { border: 1px solid var(--global-divider-color); background: none; color: var(--global-text-color); border-radius: 1rem; padding: .1rem .6rem; font-size: .8rem; cursor: pointer; }
  .sg-chip[aria-pressed="false"] { opacity: .4; text-decoration: line-through; }
  .sg-chip small { opacity: .6; }
  .sg-dot { display: inline-block; width: .7em; height: .7em; border-radius: 50%; margin-right: .35em; vertical-align: baseline; }
  .sg-body { display: flex; gap: 1rem; }
  .sg-canvas { flex: 1 1 auto; min-width: 0; height: 72vh; border: 1px solid var(--global-divider-color); border-radius: .5rem; background: var(--global-bg-color); cursor: grab; touch-action: none; }
  .sg-panel { flex: 0 0 18rem; max-height: 72vh; overflow-y: auto; font-size: .9rem; }
  .sg-panel h3 { font-size: 1.15rem; margin-top: 0; }
  .sg-panel h4 { font-size: .8rem; text-transform: uppercase; letter-spacing: .05em; opacity: .7; margin: 1rem 0 .3rem; }
  .sg-panel ul { list-style: none; padding: 0; margin: 0; }
  .sg-meta, .sg-hint { opacity: .75; }
  .sg-link { background: none; border: 0; padding: .1rem 0; color: var(--global-theme-color); text-align: left; cursor: pointer; }
  .sg-link:hover { text-decoration: underline; }
  @media (max-width: 768px) { .sg-body { flex-direction: column; } .sg-panel { flex-basis: auto; max-height: none; } .sg-canvas { height: 60vh; } }

  .sg-edge { stroke: var(--global-text-color); stroke-opacity: .18; stroke-width: 1; }
  .sg-edge-link { stroke-opacity: .45; stroke-width: 1.4; }
  .sg-edge-subtag { stroke-dasharray: 3 3; }
  .sg-node circle { stroke: var(--global-bg-color); stroke-width: 1.5; cursor: pointer; }
  .sg-node text { fill: var(--global-text-color); font-size: 10px; text-anchor: middle; pointer-events: none; paint-order: stroke; stroke: var(--global-bg-color); stroke-width: 3px; display: none; }
  .sg-node:focus { outline: none; }
  .sg-node:focus circle, .sg-pinned circle { stroke: var(--global-theme-color); stroke-width: 3; }
  .sg-labeled text, .sg-pinned text, .sg-zoomed .sg-node text, .sg-focus .sg-on text { display: block; }
  .sg-focus .sg-node:not(.sg-on) { opacity: .15; }
  .sg-focus .sg-edge:not(.sg-on) { stroke-opacity: .05; }
  .sg-focus .sg-edge.sg-on { stroke-opacity: .8; stroke: var(--global-theme-color); }

  .sg-post { fill: var(--sg-post); } .sg-dot.sg-post { background: var(--sg-post); }
  .sg-eigenlucy { fill: var(--sg-eigenlucy); } .sg-dot.sg-eigenlucy { background: var(--sg-eigenlucy); }
  .sg-project { fill: var(--sg-project); } .sg-dot.sg-project { background: var(--sg-project); }
  .sg-news { fill: var(--sg-news); } .sg-dot.sg-news { background: var(--sg-news); }
  .sg-page { fill: var(--sg-page); } .sg-dot.sg-page { background: var(--sg-page); }
  .sg-tag { fill: var(--sg-tag); } .sg-dot.sg-tag { background: var(--sg-tag); }
  .sg-category { fill: var(--sg-category); } .sg-dot.sg-category { background: var(--sg-category); }
</style>
