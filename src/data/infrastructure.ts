/**
 * THALES current state — the only data source for every page and the 3D topology.
 * Mirrors the THALES SSOT. Public site: no IPs, VMIDs, ports, tunnel IDs or open issues.
 */

export const AS_OF = 'December 19, 2026';

export interface ProxmoxHost { name: string; model: string; cpu: string; ram: string; disk: string }
export interface Device { name: string; model: string; role: string }
export interface Named { name: string; detail: string }
export interface Guest { name: string; type: 'LXC' | 'VM'; role: string }
export interface K8sNode { name: string; role: 'control-plane' | 'worker'; host: string }
export interface Workload { name: string; namespace: string; what: string; public: boolean; relay?: boolean }

const optiplex = { model: 'Dell OptiPlex 7070 Micro', cpu: 'i7-9700T (8 cores)', ram: '32GB', disk: 'Micron 5200 1.92TB (Ceph OSD)' };

export const hardware: { proxmox: ProxmoxHost[]; network: Device[]; storage: Device[]; clients: Device[] } = {
  proxmox: [
    { name: 'thales-01', ...optiplex },
    { name: 'thales-02', ...optiplex },
    { name: 'thales-03', ...optiplex },
    { name: 'thales-04', ...optiplex, disk: '256GB NVMe (OS only, no Ceph OSD)' },
  ],
  network: [
    { name: 'leonidas', model: 'Dell OptiPlex 7050 Micro', role: 'pfSense 2.7.2 — the only router: inter-VLAN default-deny firewall, Suricata IDS, BGP peer for Cilium' },
    { name: 'bias', model: 'Cisco WS-C3560CX-12PC-S', role: 'Core switch, Layer 2 only — 802.1Q trunks to every node' },
    { name: 'Ceph mesh', model: 'TP-Link TL-SG108 + USB 3 NICs', role: 'Isolated Ceph replication network, backup corosync ring' },
  ],
  storage: [
    { name: 'solon', model: 'ZimaBoard 2 (Intel N150, 8GB)', role: 'TrueNAS SCALE 25.10 — ZFS pools for media (4TB) and backups (2TB)' },
  ],
  clients: [
    { name: 'alcibiades', model: 'Ryzen 5 7600X workstation', role: 'Domain-joined Windows desktop' },
    { name: 'xenophanes', model: 'ThinkPad T480', role: 'Arch Linux / Hyprland — primary dev machine' },
  ],
};

export const vlans: { name: string; purpose: string }[] = [
  { name: 'MGMT', purpose: 'Hypervisors, switch and firewall management' },
  { name: 'INFRA', purpose: 'Active Directory, DNS, PKI, registry, management hosts' },
  { name: 'COMPUTE', purpose: 'Kubernetes nodes, Ceph public network, LoadBalancer pool' },
  { name: 'STORAGE', purpose: 'NAS and backup server' },
  { name: 'MEDIA', purpose: 'Plex' },
  { name: 'CLIENTS', purpose: 'Workstations' },
  { name: 'DMZ', purpose: 'Isolated audit host' },
  { name: 'Ceph mesh', purpose: 'OSD replication and corosync backup ring, physically separate' },
];

/** Proxmox guests by host. Kubernetes node VMs are listed in `kubernetes`. */
export const guests: Record<string, Guest[]> = {
  'thales-01': [
    { name: 'cratylus-01', type: 'LXC', role: 'Technitium DNS' },
    { name: 'hippodamus', type: 'LXC', role: 'Management — kubectl, talosctl, Terraform, Ansible' },
    { name: 'timaeus', type: 'VM', role: 'AD domain controller (primary), DHCP' },
    { name: 'gorgias', type: 'VM', role: 'AD CS — THALES-Root-CA' },
  ],
  'thales-02': [
    { name: 'cratylus-02', type: 'LXC', role: 'Technitium DNS' },
    { name: 'hippias', type: 'LXC', role: 'Tailscale subnet router' },
    { name: 'simmias', type: 'VM', role: 'AD domain controller (secondary)' },
    { name: 'zeno', type: 'VM', role: 'Docker registry for CI builds' },
  ],
  'thales-03': [
    { name: 'cratylus-03', type: 'LXC', role: 'Technitium DNS' },
    { name: 'aristophanes', type: 'LXC', role: 'Plex, iGPU Quick Sync passthrough' },
    { name: 'pittacus', type: 'LXC', role: 'Proxmox Backup Server' },
    { name: 'chilon', type: 'LXC', role: 'Syslog collector' },
    { name: 'odysseus', type: 'LXC', role: 'AI workspace' },
  ],
  'thales-04': [
    { name: 'aristides', type: 'LXC', role: 'euthyna — whole-system mistake audit, isolated in the DMZ' },
    { name: 'hippocrates', type: 'LXC', role: 'Read-only triage access for an external AI agent' },
  ],
};

export const storage: Named[] = [
  { name: 'Ceph Squid 19.2', detail: '3 MON / 4 MGR / 3 OSD, 5.2 TiB raw, ~1.6 TiB usable at size 3 — block storage for Proxmox guest disks and Kubernetes PVCs' },
  { name: 'ZFS on solon', detail: 'Media library over NFS; Proxmox Backup Server datastore' },
  { name: 'Backups', detail: 'PBS nightly, GFS 7/4/3; RBD snapshots of Kubernetes PVCs nightly, metrics stores excepted; etcd and Vault Raft snapshots daily' },
];

export const kubernetes: { name: string; summary: string; nodes: K8sNode[] } = {
  name: 'anaximander',
  summary: 'Talos Linux v1.14.5, Kubernetes v1.36.6 — 3 control planes, 4 workers, all VMs on Proxmox. Immutable, API-only nodes: no shell, no SSH.',
  nodes: [
    { name: 'anaximander-cp1', role: 'control-plane', host: 'thales-01' },
    { name: 'anaximander-cp2', role: 'control-plane', host: 'thales-02' },
    { name: 'anaximander-w3', role: 'worker', host: 'thales-02' },
    { name: 'anaximander-cp3', role: 'control-plane', host: 'thales-03' },
    { name: 'anaximander-w4', role: 'worker', host: 'thales-03' },
    { name: 'anaximander-w1', role: 'worker', host: 'thales-04' },
    { name: 'anaximander-w2', role: 'worker', host: 'thales-04' },
  ],
};

export const platform: { name: string; version: string; purpose: string }[] = [
  { name: 'Cilium', version: '1.20.1', purpose: 'eBPF CNI, kube-proxy replacement, WireGuard pod encryption, LB-IPAM + BGP, Hubble; default-deny ingress and egress' },
  { name: 'Flux CD', version: 'v2.7', purpose: 'GitOps — raw manifests plus pinned HelmReleases' },
  { name: 'ceph-csi-rbd', version: '3.17.1', purpose: 'Default StorageClass on the Proxmox Ceph cluster' },
  { name: 'HashiCorp Vault', version: 'chart 0.34.1', purpose: 'KV v2 secrets, Kubernetes auth, audit log, daily Raft snapshots' },
  { name: 'External Secrets', version: 'chart 2.9.0', purpose: 'Per-namespace Vault SecretStores; Reloader restarts consumers on change' },
  { name: 'Kyverno', version: 'v1.19.2', purpose: 'Admission control — seven CEL policies, five enforcing and two in audit' },
  { name: 'Traefik', version: 'v3.7', purpose: 'Ingress DaemonSet behind a Cilium LoadBalancer and the Cloudflare tunnel' },
  { name: 'Authentik', version: '2025.2.4', purpose: 'SSO — AD as LDAP source, OIDC and forward-auth for apps' },
  { name: 'Knative Serving', version: 'v1.23.0', purpose: 'Scale-to-zero services on Kourier' },
  { name: 'Flagger', version: '1.45.0', purpose: 'Blue/green promotion gates for the portfolio site' },
  { name: 'Observability', version: 'Grafana 12.4', purpose: 'kube-prometheus-stack, Loki, Jaeger, Alertmanager to Discord with AI triage via n8n, kubecost' },
];

/** `public` = reachable from the internet; `relay` = via themistocles, not Traefik. */
export const workloads: Workload[] = [
  { name: 'Portfolio', namespace: 'portfolio', what: 'jasonharker.com — static Astro, Flagger blue/green', public: true },
  { name: 'This site', namespace: 'lemp', what: 'Astro on Node.js + MariaDB', public: true },
  { name: 'City Pulse', namespace: 'city-pulse', what: 'Las Vegas place-history site — Go + PostgreSQL', public: true },
  { name: 'Objectle', namespace: 'objectle', what: 'Daily 3D-object guessing game — Three.js, Fastify + PostgreSQL', public: true },
  { name: 'Nextcloud', namespace: 'nextcloud', what: 'File sync and office suite, OIDC login', public: true },
  { name: 'Grafana', namespace: 'monitoring', what: 'Dashboards, metrics, logs, alerting', public: true },
  { name: 'Authentik', namespace: 'authentik', what: 'Identity provider', public: true },
  { name: 'Guacamole', namespace: 'guacamole', what: 'Browser remote desktop behind SSO', public: true },
  { name: 'Jenkins', namespace: 'jenkins', what: 'CI: Kaniko build, Trivy gate, push, Flux commit', public: true },
  { name: 'Navidrome', namespace: 'media', what: 'Music streaming', public: true, relay: true },
  { name: 'Media automation', namespace: 'media', what: 'Sonarr, Radarr, Lidarr, Prowlarr, Bazarr, SABnzbd, Overseerr, Wizarr', public: false },
  { name: 'Backstage', namespace: 'backstage', what: 'Self-service templates: a new service or Knative function by pull request', public: false },
  { name: 'n8n', namespace: 'n8n', what: 'Alert triage, weekly audit, docs drift checks', public: false },
  { name: 'Oracle', namespace: 'oracle', what: 'pythia (Knative, scales to zero) and hestia, its watcher', public: false },
  { name: 'SSOT tools', namespace: 'ssot-tools', what: 'allocator (Knative, scales to zero) — next free docs number', public: false },
  { name: 'kubecost', namespace: 'kubecost', what: 'Cost allocation', public: false },
];

export const coreServices: Named[] = [
  { name: 'Active Directory', detail: 'thales.local on timaeus and simmias; single identity source' },
  { name: 'PKI', detail: 'Enterprise root CA on gorgias, RSA 4096, issues internal certificates' },
  { name: 'DNS', detail: 'cratylus — three-node Technitium cluster, recursive from root hints, DNSSEC, blocklists' },
  { name: 'Backup', detail: 'Proxmox Backup Server on pittacus' },
];

export const externalAccess: Named[] = [
  { name: 'Cloudflare Tunnel', detail: 'Outbound-only: in-cluster cloudflared to Traefik. Serves jasonharker.com and the app subdomains.' },
  { name: 'Streaming relay', detail: 'Plex and Navidrome ride Tailscale to an external VPS (themistocles) — kept off Cloudflare per its ToS' },
  { name: 'Tailscale', detail: 'Admin access via subnet router hippias; tag-based ACLs managed in git' },
];

export const lessons: { title: string; lessons: string[] }[] = [
  { title: 'Networking', lessons: [
    'A VLAN move is two changes — switch trunk and guest tag. Half of it fails silently.',
    'externalTrafficPolicy: Local is load-bearing: under Cluster, SNAT hides the client and source allowlists pass everything.',
    'A config line existing is not a config line working — verify behaviour, not presence.',
  ] },
  { title: 'Cilium', lessons: [
    'A values-only Helm upgrade does not restart the agents; restart the DaemonSet and check cilium-dbg.',
    "MTU auto-detection picked the Tailscale interface's 1280 on every node. Pin it.",
  ] },
  { title: 'Storage', lessons: [
    'ceph-csi under a baseline PodSecurity namespace: every pod silently rejected, the HelmRelease just hangs.',
    'An NFS mount is a shutdown dependency too — cut the path mid-reboot and the node wedges.',
  ] },
  { title: 'Secrets', lessons: [
    'Enabling SOPS decryption and adding the first secret in one commit applies ciphertext on the first reconcile.',
    "Under default-deny egress, Vault's Kubernetes auth needs the API server — or every SecretStore goes invalid.",
  ] },
  { title: 'Hardware', lessons: [
    '"Dead" NICs were self-inflicted forced-mode PHY wedges. Check your own history before blaming hardware.',
    'Never run a change whose recovery needs hands on the machine.',
  ] },
  { title: 'Operations', lessons: [
    'Proxmox HA migrate with local storage destroyed a control plane VM. Shared storage first.',
    'Correct documentation in place — appended corrections contradicted each other within a day.',
  ] },
];

export const versions: Record<string, string> = {
  'Proxmox VE': '9.2', 'Talos Linux': 'v1.14.5', Kubernetes: 'v1.36.6', Cilium: '1.20.1',
  Ceph: 'Squid 19.2.6', pfSense: '2.7.2', 'TrueNAS SCALE': '25.10', Traefik: 'v3.7',
  Authentik: '2025.2.4', Grafana: '12.4.12', Kyverno: 'v1.19.2', Vault: 'chart 0.34.1', 'Knative Serving': 'v1.23.0',
  Nextcloud: '34.0.3', 'Technitium DNS': '15.4',
};

export const stats: Record<string, string | number> = {
  'Proxmox nodes': hardware.proxmox.length,
  'Kubernetes nodes': kubernetes.nodes.length,
  RAM: `${32 * hardware.proxmox.length}GB`,
  'Ceph usable': '1.6 TiB',
  VLANs: vlans.length,
};

// ---- 3D topology, derived from the lists above. y comes from the layer in HardwareNodes.js LAYER_CONFIG.

export interface TopologyNode {
  id: string; name: string; layer: string; meshType: string;
  x: number; z: number; dy: number; details: Record<string, string>;
}
export interface TopologyLink { from: string; to: string; type: string }

function buildTopology(): { nodes: TopologyNode[]; connections: TopologyLink[] } {
  const hostPos: Record<string, [number, number]> = {
    'thales-01': [-10, -6], 'thales-02': [10, -6], 'thales-03': [10, 6], 'thales-04': [-10, 6],
  };
  const nodes: TopologyNode[] = [];
  const links: TopologyLink[] = [];
  const add = (id: string, layer: string, meshType: string, x: number, z: number, details: Record<string, string> = {}, dy = 0) => {
    nodes.push({ id, name: id, layer, meshType, x, z, dy, details });
  };
  // Place `items` evenly on a circle around (cx, cz).
  const ring = (items: unknown[], cx: number, cz: number, r: number): [number, number][] =>
    items.map((_, i) => [cx + r * Math.cos((2 * Math.PI * i) / items.length), cz + r * Math.sin((2 * Math.PI * i) / items.length)]);

  for (const h of hardware.proxmox) {
    const [x, z] = hostPos[h.name];
    add(h.name, 'physical', 'server', x, z, { model: h.model, cpu: h.cpu, ram: h.ram });
    links.push({ from: 'bias', to: h.name, type: 'network' });
  }
  add('leonidas', 'physical', 'switch', 0, -12, { role: 'pfSense firewall / router' }, -1.5);
  add('bias', 'physical', 'switch', 0, -3, { role: 'Core switch' }, -1);
  add('solon', 'physical', 'server', 17, 3, { role: 'TrueNAS ZFS NAS' });
  add('alcibiades', 'physical', 'server', -17, 5, { role: 'Workstation' });
  add('xenophanes', 'physical', 'server', -17, -3, { role: 'Dev laptop' });
  for (const n of ['leonidas', 'solon', 'alcibiades', 'xenophanes']) links.push({ from: 'bias', to: n, type: 'network' });
  links.push(
    { from: 'thales-01', to: 'thales-02', type: 'cluster' },
    { from: 'thales-02', to: 'thales-03', type: 'cluster' },
    { from: 'thales-03', to: 'thales-04', type: 'cluster' },
    { from: 'thales-04', to: 'thales-01', type: 'cluster' },
  );

  for (const [host, list] of Object.entries(guests)) {
    ring(list, ...hostPos[host], 4.5).forEach(([x, z], i) => {
      const g = list[i];
      add(g.name, 'proxmox', g.type === 'LXC' ? 'container' : 'vm', x, z, { role: g.role, host });
      links.push({ from: host, to: g.name, type: 'vm' });
    });
  }
  links.push({ from: 'solon', to: 'pittacus', type: 'app' });
  links.push({ from: 'solon', to: 'aristophanes', type: 'media' });
  links.push({ from: 'hippias', to: 'aristophanes', type: 'media' });

  for (const host of Object.keys(hostPos)) {
    const onHost = kubernetes.nodes.filter((n) => n.host === host);
    ring(onHost, ...hostPos[host], 2.5).forEach(([x, z], i) => {
      const n = onHost[i];
      add(n.name, 'kubernetes', n.role === 'worker' ? 'k8s-worker' : 'k8s-control', x, z, { role: n.role, host });
      links.push({ from: host, to: n.name, type: 'vm' });
      links.push(n.role === 'worker'
        ? { from: 'traefik', to: n.name, type: 'pod' }
        : { from: n.name, to: `anaximander-cp${(Number(host.at(-1)) % 3) + 1}`, type: 'cluster' });
    });
  }

  ring(workloads, 0, 0, 11).forEach(([x, z], i) => {
    const w = workloads[i];
    add(w.name, 'services', 'pod', x, z, { namespace: w.namespace, what: w.what });
    if (w.public && !w.relay) links.push({ from: 'traefik', to: w.name, type: 'traffic' });
  });
  add('traefik', 'kubernetes', 'pod', 0, 0, { role: 'Ingress DaemonSet on every worker' });
  add('cloudflared', 'services', 'service', 0, 0, { role: 'Cloudflare tunnel connector ×2' });
  links.push({ from: 'cloudflared', to: 'traefik', type: 'traffic' });
  links.push({ from: 'zeno', to: 'Jenkins', type: 'app' });
  links.push({ from: 'solon', to: 'Navidrome', type: 'media' });
  links.push({ from: 'solon', to: 'Media automation', type: 'media' });
  links.push({ from: 'hippias', to: 'Navidrome', type: 'media' });

  add('Internet', 'external', 'cloud', 0, -8, { role: 'Public traffic' }, 3);
  add('Cloudflare', 'external', 'cloud', 0, 0, { role: 'Edge, WAF, tunnel' });
  add('Tailscale', 'external', 'service', -8, -4, { role: 'Admin access, tag-based ACLs' });
  add('themistocles', 'external', 'service', 8, -4, { role: 'VPS relay for Plex and Navidrome' });
  links.push(
    { from: 'Internet', to: 'Cloudflare', type: 'external' },
    { from: 'Internet', to: 'leonidas', type: 'external' },
    { from: 'Internet', to: 'themistocles', type: 'external' },
    { from: 'Cloudflare', to: 'cloudflared', type: 'external' },
    { from: 'Tailscale', to: 'hippias', type: 'external' },
    { from: 'themistocles', to: 'Tailscale', type: 'external' },
  );

  return { nodes, connections: links };
}

export const topology = buildTopology();

const nodeIds = new Set(topology.nodes.map((n) => n.id));

/** The explorer URL for `name`, or null when the scene has no node by that name. */
export const nodeHref = (name: string): string | null =>
  nodeIds.has(name) ? `/topology#node=${encodeURIComponent(name)}` : null;
