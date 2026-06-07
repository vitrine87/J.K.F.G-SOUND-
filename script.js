/**
 * ============================================================
 *  J.K.F.G SOUND — script.js v3.1 CONSOLIDATED
 *  Motor completo: Router · UI · Modals · Forms · Supabase
 *  RTA · Showroom · Admin · Gallery · Tracker · Background
 * ============================================================
 */
"use strict";

/* ============================================================
   SEÇÃO 0 — CONFIGURAÇÃO SUPABASE
   Cole aqui a URL e a ANON KEY do seu projeto Supabase.
   A anon key é pública por design; a segurança real vem do
   Row Level Security (RLS) configurado no painel Supabase.
   ============================================================ */
const SUPABASE_URL = 'https://kvnopqpugjokzbzxnkwe.supabase.co';
const SUPABASE_KEY = 'sb_publishable_vGPEpnJXsmSzQQr4s-E7Ag_oQu1bu56';

/* ============================================================
   SEÇÃO 1 — NAMESPACE & ESTADO GLOBAL
   ============================================================ */
const JKFG = {
    version: '3.1.0',

    /* ── Estado único da aplicação ── */
    state: {
        currentUser:    null,
        sessionActive:  false,
        activePage:     'home',
        products:       [],     // cache da vitrine
        leads:          [],     // cache dos leads (admin)
        rtaActive:      false,
        showroomActive: false,
        searchDebounce: null,
    },

    /* ── Logger colorido no console ── */
    log(msg, type = 'info') {
        const ts  = new Date().toLocaleTimeString('pt-BR');
        const map = {
            info:    'color:#00f3ff;font-weight:600',
            success: 'color:#0aff8a;font-weight:600',
            warn:    'color:#ffd700;font-weight:600',
            error:   'color:#ff2a6d;font-weight:600;border:1px solid #ff2a6d;padding:1px 4px',
        };
        console.log(`%c[JKFG ${ts}] ${msg}`, map[type] || map.info);
    },
};

window.JKFG = JKFG;

/* Atalhos de DOM */
const $id  = id  => document.getElementById(id);
const $qs  = sel => document.querySelector(sel);
const $all = sel => document.querySelectorAll(sel);

/* ============================================================
   SEÇÃO 2 — CLIENTE SUPABASE
   ============================================================ */
let DB = null; // cliente supabase

function initSupabase() {
    if (typeof supabase === 'undefined') {
        JKFG.log('SDK Supabase não encontrado. Modo offline ativo.', 'warn');
        return;
    }
    try {
        DB = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
        JKFG.log('Supabase conectado.', 'success');

        /* Monitora mudanças de sessão em tempo real */
        DB.auth.onAuthStateChange((event, session) => {
            JKFG.Auth._applySession(session);
        });
    } catch (e) {
        JKFG.log(`Supabase CRÍTICO: ${e.message}`, 'error');
    }
}

/* ============================================================
   SEÇÃO 3 — UTILITÁRIOS (throttle · debounce · toast · safe)
   ============================================================ */
JKFG.Utils = {
    throttle(fn, ms) {
        let last = 0;
        return function (...a) {
            const now = Date.now();
            if (now - last >= ms) { last = now; fn.apply(this, a); }
        };
    },

    debounce(fn, ms) {
        let t;
        return function (...a) { clearTimeout(t); t = setTimeout(() => fn.apply(this, a), ms); };
    },

    /* Texto seguro — nunca innerHTML com dados externos */
    safeText: (el, txt) => { if (el) el.textContent = txt ?? ''; },

    /* Formata valor em Real */
    currency: (v) => 'R$ ' + parseFloat(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 }),

    /* Gera ID de projeto único JK-XXXXXX */
    generateProjectID() {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        return 'JK-' + Array.from({ length: 6 }, () =>
            chars[Math.floor(Math.random() * chars.length)]
        ).join('');
    },

    /* Data mínima (hoje) para campos de data */
    setMinDate(inputId) {
        const el = $id(inputId);
        if (el) el.min = new Date().toISOString().split('T')[0];
    },
};

/* ============================================================
   SEÇÃO 4 — TOAST (notificações flutuantes)
   ============================================================ */
JKFG.Toast = {
    show(message, type = 'info', duration = 4500) {
        const container = $id('toast-container');
        if (!container) return;

        const icons = { success: 'check-circle', error: 'exclamation-triangle', warn: 'exclamation-circle', info: 'info-circle' };
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.setAttribute('role', 'alert');

        const i = document.createElement('i');
        i.className = `fas fa-${icons[type] || icons.info}`;
        i.setAttribute('aria-hidden', 'true');

        const span = document.createElement('span');
        span.textContent = message; // textContent → sem XSS

        toast.appendChild(i);
        toast.appendChild(span);
        container.appendChild(toast);

        const dismiss = () => {
            toast.style.opacity   = '0';
            toast.style.transform = 'translateX(110%)';
            toast.style.transition= 'opacity .35s, transform .35s';
            setTimeout(() => toast.remove(), 380);
        };

        toast.addEventListener('click', dismiss);
        setTimeout(dismiss, duration);

        JKFG.log(`Toast [${type}]: ${message}`);
    },
};

/* ============================================================
   SEÇÃO 5 — MODAIS (abrir · fechar · backdrop · Escape)
   ============================================================ */
JKFG.Modal = {
    open(id) {
        const el = $id(id);
        if (!el) { JKFG.log(`Modal #${id} não encontrado.`, 'error'); return; }
        el.classList.add('active');
        el.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
        /* Foca o primeiro campo interativo */
        setTimeout(() => {
            const first = el.querySelector('input:not([type="hidden"]), select, textarea, button:not(.modal-close)');
            if (first) first.focus();
        }, 200);
        JKFG.log(`Modal aberto: #${id}`);
    },

    close(id) {
        const el = $id(id);
        if (!el) return;
        el.classList.remove('active');
        el.setAttribute('aria-hidden', 'true');
        /* Só libera scroll se não houver outro modal aberto */
        if (!$qs('.modal-overlay.active')) document.body.style.overflow = '';
        JKFG.log(`Modal fechado: #${id}`);
    },

    closeAll() {
        $all('.modal-overlay.active').forEach(m => this.close(m.id));
    },

    /* Modal inline de produto (dentro do admin) */
    openProduct() {
        const el = $id('admin-modal-overlay');
        if (el) { el.style.display = 'flex'; document.body.style.overflow = 'hidden'; }
    },

    closeProduct() {
        const el = $id('admin-modal-overlay');
        if (el) { el.style.display = 'none'; if (!$qs('.modal-overlay.active')) document.body.style.overflow = ''; }
    },
};

/* ============================================================
   SEÇÃO 6 — ROUTER (SPA sem reload de página)
   ============================================================ */
JKFG.Router = {
    /* mapa: chave curta → id da section no HTML */
    views: {
        home:     'view-home',
        store:    'view-store',
        gallery:  'view-gallery',
        services: 'view-services',
        tracker:  'view-tracker',
        admin:    'view-admin',
        showroom: 'view-showroom',
    },

    /* callbacks ao entrar em cada view */
    hooks: {
        home:     () => {},
        store:    () => { JKFG.Store.load(); },
        gallery:  () => { JKFG.Gallery.load(); },
        services: () => {},
        tracker:  () => { JKFG.Utils.setMinDate('age-data'); },
        admin:    () => { if (JKFG.state.sessionActive) JKFG.Admin.refresh(); },
        showroom: () => { JKFG.Showroom.activate(); },
    },

    navigate(route) {
        /* Normaliza: aceita 'home', 'view-home', '#view-home' */
        let key = String(route).replace(/^#/, '').replace(/^view-/, '');

        /* Guard de rota admin */
        if (key === 'admin' && !JKFG.state.sessionActive) {
            JKFG.log('ROUTER: admin bloqueado — abrindo login.', 'warn');
            JKFG.Modal.open('modal-login-admin');
            return;
        }

        /* Guard de rota showroom */
        if (key === 'showroom' && !JKFG.state.sessionActive) {
            JKFG.Toast.show('Faça login para acessar o modo showroom.', 'warn');
            return;
        }

        const viewId = this.views[key];
        if (!viewId) {
            JKFG.log(`ROUTER: rota desconhecida "${key}" → home`, 'warn');
            this.navigate('home');
            return;
        }

        /* Sair do showroom antes de trocar de view */
        if (JKFG.state.showroomActive && key !== 'showroom') {
            JKFG.Showroom.deactivate(false); // false = não redireciona de volta
        }

        /* Esconde todas as sections */
        $all('.page-section').forEach(s => s.classList.remove('active-view'));

        /* Mostra a section alvo */
        const target = $id(viewId);
        if (!target) { JKFG.log(`ROUTER: #${viewId} não existe no DOM.`, 'error'); return; }
        target.classList.add('active-view');

        /* Estado & URL */
        JKFG.state.activePage = key;
        window.history.pushState({ page: key }, '', `#${viewId}`);

        /* Atualiza island nav */
        this._updateNav(key);

        /* Scroll ao topo (exceto showroom que é fixed) */
        if (key !== 'showroom') window.scrollTo({ top: 0, behavior: 'instant' });

        /* Hook da rota */
        if (this.hooks[key]) this.hooks[key]();
        JKFG.log(`ROUTER → ${key.toUpperCase()}`);
    },

    _updateNav(key) {
        $all('.floating-nav .nav-item').forEach(el => {
            const nav = el.dataset.nav;
            const active = nav === key;
            el.classList.toggle('active', active);
            el.setAttribute('aria-current', active ? 'page' : 'false');
        });
    },

    _fromHash() {
        const hash = window.location.hash.replace('#', '') || 'view-home';
        this.navigate(hash);
    },

    init() {
        window.addEventListener('popstate', () => this._fromHash());
        this._fromHash();
        JKFG.log('Router iniciado.');
    },
};

/* ============================================================
   SEÇÃO 7 — AUTENTICAÇÃO SUPABASE
   ============================================================ */
JKFG.Auth = {
    _applySession(session) {
        JKFG.state.sessionActive = !!session;
        JKFG.state.currentUser   = session?.user ?? null;
        document.body.classList.toggle('admin-logged', !!session);

        const btn = $id('btn-admin-access');
        if (btn) {
            btn.title = session ? 'Painel Admin' : 'Acesso Técnico';
            btn.querySelector('i').className = session ? 'fas fa-shield-alt' : 'fas fa-fingerprint';
        }
        JKFG.log(`Auth: ${session ? 'LOGADO (' + session.user.email + ')' : 'DESLOGADO'}`, session ? 'success' : 'info');
    },

    async checkSession() {
        if (!DB) return;
        const { data: { session } } = await DB.auth.getSession();
        this._applySession(session);
    },

    async login(email, password) {
        if (!DB) throw new Error('Sistema offline. Supabase não configurado.');
        const { data, error } = await DB.auth.signInWithPassword({ email, password });
        if (error) throw error;
        return data;
    },

    async logout() {
        if (DB) await DB.auth.signOut();
        this._applySession(null);
        JKFG.Toast.show('SESSÃO ENCERRADA.', 'info');
        JKFG.Router.navigate('home');
    },
};

/* ============================================================
   SEÇÃO 8 — BACKGROUND CANVAS (partículas flutuantes)
   ============================================================ */
JKFG.Background = {
    canvas: null,
    ctx:    null,
    W: 0, H: 0,
    particles: [],
    raf: null,

    init() {
        this.canvas = $id('bg-canvas');
        if (!this.canvas) return;
        this.ctx = this.canvas.getContext('2d');
        this._resize();
        window.addEventListener('resize', JKFG.Utils.throttle(() => this._resize(), 200));
        this._spawn(50);
        this._tick();
        JKFG.log('Background canvas iniciado.');
    },

    _resize() {
        this.W = this.canvas.width  = window.innerWidth;
        this.H = this.canvas.height = window.innerHeight;
    },

    _spawn(n) {
        this.particles = Array.from({ length: n }, () => ({
            x:  Math.random() * this.W,
            y:  Math.random() * this.H,
            r:  Math.random() * 1.8 + 0.4,
            vx: (Math.random() - 0.5) * 0.4,
            vy: (Math.random() - 0.5) * 0.4,
            a:  Math.random() * 0.45 + 0.1,
        }));
    },

    _tick() {
        const { ctx, W, H } = this;
        ctx.clearRect(0, 0, W, H);

        /* Conexões entre partículas próximas */
        for (let i = 0; i < this.particles.length; i++) {
            for (let j = i + 1; j < this.particles.length; j++) {
                const p = this.particles[i], q = this.particles[j];
                const dx = p.x - q.x, dy = p.y - q.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < 120) {
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(q.x, q.y);
                    ctx.strokeStyle = `rgba(10,100,255,${(1 - dist / 120) * 0.15})`;
                    ctx.lineWidth = 0.6;
                    ctx.stroke();
                }
            }
        }

        /* Partículas */
        this.particles.forEach(p => {
            p.x += p.vx; p.y += p.vy;
            if (p.x < 0 || p.x > W) p.vx *= -1;
            if (p.y < 0 || p.y > H) p.vy *= -1;

            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(0,120,255,${p.a})`;
            ctx.fill();
        });

        this.raf = requestAnimationFrame(() => this._tick());
    },

    /* Parallax suave dos orbs com o mouse */
    initMouseParallax() {
        if (!window.matchMedia('(pointer:fine)').matches) return;
        document.addEventListener('mousemove', JKFG.Utils.throttle(e => {
            const cx = window.innerWidth  / 2;
            const cy = window.innerHeight / 2;
            const dx = (e.clientX - cx) * 0.015;
            const dy = (e.clientY - cy) * 0.015;
            const orbs = $all('.bg-orb');
            orbs.forEach((orb, i) => {
                const s = [1, 0.6, 0.35][i] || 0.5;
                orb.style.transform = `translate(${dx * s}px, ${dy * s}px)`;
            });
        }, 25));
    },
};

/* ============================================================
   SEÇÃO 9 — ANIMAÇÕES DE SCROLL & HEADER
   ============================================================ */
JKFG.Animate = {
    init() {
        const header = $qs('.main-header');
        if (header) {
            window.addEventListener('scroll', JKFG.Utils.throttle(() => {
                header.classList.toggle('scrolled', window.scrollY > 60);
            }, 60), { passive: true });
        }

        /* IntersectionObserver para revelar cards ao entrar na viewport */
        if ('IntersectionObserver' in window) {
            const io = new IntersectionObserver(entries => {
                entries.forEach(e => {
                    if (e.isIntersecting) {
                        e.target.style.opacity   = '1';
                        e.target.style.transform = 'translateY(0)';
                        io.unobserve(e.target);
                    }
                });
            }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });

            /* Reaplica o observer sempre que novos cards são gerados */
            JKFG.Animate._io = io;
        }

        /* GSAP — se disponível */
        if (typeof gsap !== 'undefined') {
            gsap.from('.hero-title-glitch', { duration: 1.2, y: 40, opacity: 0, ease: 'power3.out', delay: 0.3 });
            gsap.from('.hero-description',  { duration: 1,   y: 20, opacity: 0, ease: 'power2.out', delay: 0.7 });
            gsap.from('.hero-btns-group',   { duration: 0.9, y: 20, opacity: 0, ease: 'power2.out', delay: 1.0 });
        }

        JKFG.log('Animações iniciadas.');
    },

    observeCards() {
        if (!JKFG.Animate._io) return;
        $all('.product-card, .service-card, .gallery-item, .stat-card').forEach(el => {
            el.style.opacity   = '0';
            el.style.transform = 'translateY(24px)';
            el.style.transition= 'opacity .5s ease, transform .5s ease';
            JKFG.Animate._io.observe(el);
        });
    },
};

/* ============================================================
   SEÇÃO 10 — VITRINE / STORE
   ============================================================ */
JKFG.Store = {
    cache:    [],
    category: 'all',

    async load() {
        const grid = $id('store-grid');
        if (!grid) return;

        grid.innerHTML = `
            <div class="loading-placeholder" style="grid-column:1/-1">
                <i class="fas fa-circle-notch fa-spin"></i>
                <span>SINCRONIZANDO CATÁLOGO...</span>
            </div>`;

        if (!DB) {
            this._renderEmpty(grid, 'Conexão com banco de dados não configurada.');
            return;
        }

        try {
            /* Busca todos os produtos sem filtrar por is_active
               (a coluna pode não existir em projetos mais antigos).
               O filtro é aplicado em memória no _render(). */
            const { data, error } = await DB
                .from('produtos')
                .select('*')
                .order('preco', { ascending: false });

            if (error) throw error;

            this.cache           = data || [];
            JKFG.state.products  = this.cache;
            JKFG.log(`Store: ${this.cache.length} produtos carregados.`, 'success');
            this._render(this.cache);

        } catch (err) {
            JKFG.log(`Store ERRO: ${err.message}`, 'error');
            this._renderEmpty(grid, 'Falha ao carregar catálogo. Tente novamente.');
        }
    },

    search(term) {
        const q = (term || '').toLowerCase().trim();
        if (!q) { this._render(this.cache); return; }
        const res = this.cache.filter(p =>
            [p.nome, p.descricao, p.categoria, p.marca, p.sku]
                .some(f => f && f.toLowerCase().includes(q))
        );
        this._render(res);
    },

    filter(cat) {
        this.category = cat;

        /* Atualiza chips */
        $all('.chip[data-filter]').forEach(c => {
            const active = c.dataset.filter === cat;
            c.classList.toggle('active', active);
            c.setAttribute('aria-pressed', active);
        });

        const filtered = cat === 'all'
            ? this.cache
            : this.cache.filter(p => p.categoria?.toLowerCase() === cat.toLowerCase());

        this._render(filtered);
    },

    _render(data) {
        const grid = $id('store-grid');
        if (!grid) return;

        /* Filtra inativos em memória — funciona com ou sem a coluna is_active no banco */
        const items = (data || []).filter(p => p.is_active !== false);

        if (!items.length) {
            this._renderEmpty(grid, 'Nenhum produto encontrado nesta categoria.');
            return;
        }

        const frag = document.createDocumentFragment();
        items.forEach((p, i) => {
            const card = document.createElement('div');
            card.className = 'product-card glass-morph';
            card.style.cssText = `animation-delay:${i * 40}ms`;

            /* Badge */
            const badge = document.createElement('div');
            badge.className = 'prod-badge';
            badge.textContent = (p.categoria || 'GERAL').toUpperCase();

            /* Wrapper imagem */
            const imgWrap = document.createElement('div');
            imgWrap.className = 'product-image-wrapper';
            const img = document.createElement('img');
            img.src     = p.imagem_url || 'https://via.placeholder.com/400x300/040410/00f3ff?text=JKFG+SOUND';
            img.alt     = p.nome || 'Produto';
            img.loading = 'lazy';
            img.onerror = function () { this.src = 'https://via.placeholder.com/400x300/040410/00f3ff?text=JKFG'; };
            imgWrap.appendChild(img);

            /* Info */
            const info  = document.createElement('div');
            info.className = 'product-info';

            const brand = document.createElement('span');
            brand.className   = 'prod-brand';
            brand.textContent = (p.marca || 'JKFG PREMIUM').toUpperCase();

            const name  = document.createElement('h3');
            name.textContent = p.nome || '—';

            const price = document.createElement('span');
            price.className   = 'prod-price';
            price.textContent = JKFG.Utils.currency(p.preco);

            const btn = document.createElement('button');
            btn.className = 'btn-comprar';
            btn.innerHTML = '<i class="fas fa-shopping-cart"></i> DETALHES';
            btn.addEventListener('click', () =>
                JKFG.Toast.show(`${p.nome} — Entre em contato para mais informações!`, 'info')
            );

            info.append(brand, name, price, btn);
            card.append(badge, imgWrap, info);
            frag.appendChild(card);
        });

        grid.innerHTML = '';
        grid.appendChild(frag);
        JKFG.Animate.observeCards();
        JKFG.log(`Store: ${items.length} cards renderizados.`);
    },

    _renderEmpty(grid, msg) {
        grid.innerHTML = `
            <div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:var(--text-muted);">
                <i class="fas fa-box-open" style="font-size:3rem;display:block;margin-bottom:18px;color:var(--text-dim);"></i>
                <p style="font-family:var(--font-tech);letter-spacing:1px;">${msg}</p>
            </div>`;
    },
};

/* ============================================================
   SEÇÃO 11 — GALERIA DE PROJETOS
   ============================================================ */
JKFG.Gallery = {
    _imageMode: 'upload', // 'upload' | 'url'

    async load() {
        const grid = $id('gallery-grid');
        if (!grid) return;

        if (!DB) {
            grid.innerHTML = '<p style="text-align:center;color:var(--text-muted);grid-column:1/-1;">Conexão não configurada.</p>';
            return;
        }

        grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:60px;"><i class="fas fa-circle-notch fa-spin" style="font-size:2rem;color:var(--neon-cyan);"></i></div>';

        try {
            const { data, error } = await DB
                .from('projetos')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) throw error;

            if (!data || !data.length) {
                grid.innerHTML = '<p style="text-align:center;color:var(--text-muted);grid-column:1/-1;font-family:var(--font-tech);letter-spacing:1px;">PROJETOS EM BREVE.</p>';
                return;
            }

            const frag = document.createDocumentFragment();
            data.forEach(item => {
                const el  = document.createElement('div');
                el.className = 'gallery-item';

                const img = document.createElement('img');
                img.src     = item.imagem_url || '';
                img.alt     = item.titulo || item.nome || 'Projeto JKFG';
                img.loading = 'lazy';

                const overlay = document.createElement('div');
                overlay.className = 'gallery-item-overlay';

                const h4 = document.createElement('h4');
                h4.textContent = item.titulo || item.nome || '—';
                const p  = document.createElement('p');
                p.textContent  = item.descricao || '';

                overlay.append(h4, p);
                el.append(img, overlay);
                frag.appendChild(el);
            });

            grid.innerHTML = '';
            grid.appendChild(frag);
            JKFG.Animate.observeCards();

        } catch (err) {
            JKFG.log(`Gallery ERRO: ${err.message}`, 'error');
            grid.innerHTML = '<p style="text-align:center;color:var(--neon-red);grid-column:1/-1;">Falha ao carregar projetos.</p>';
        }
    },

    /* ── Alterna modo de imagem no modal de projeto ── */
    setImageMode(mode) {
        this._imageMode = mode;
        const isUp = mode === 'upload';
        const cUp  = $id('container-proj-upload');
        const cUrl = $id('container-proj-url');
        const tUp  = $id('tab-proj-upload');
        const tUrl = $id('tab-proj-url');
        if (cUp)  cUp.style.display  = isUp ? 'flex' : 'none';
        if (cUrl) cUrl.style.display = isUp ? 'none' : 'block';
        if (tUp)  { tUp.classList.toggle('active', isUp);  tUp.setAttribute('aria-selected',  isUp); }
        if (tUrl) { tUrl.classList.toggle('active', !isUp); tUrl.setAttribute('aria-selected', !isUp); }
    },

    updateFileLabel(input) {
        const label = $id('proj-file-label');
        if (!label) return;
        if (input.files?.[0]) {
            label.textContent = `✓  ${input.files[0].name}`;
            label.style.color = 'var(--neon-green)';
        } else {
            label.textContent = 'CLIQUE AQUI PARA SELECIONAR A FOTO';
            label.style.color = '';
        }
    },

    /* ── Abre o modal e reseta o estado ── */
    openModal() {
        this._imageMode = 'upload';
        this.setImageMode('upload');
        const form = $id('form-add-projeto');
        if (form) form.reset();
        this.updateFileLabel({ files: [] });
        JKFG.Modal.open('modal-add-projeto');
    },

    /* ── Submete novo projeto ── */
    async handleAdd(event) {
        event.preventDefault();
        const form = event.target;
        const btn  = form.querySelector('button[type="submit"]');
        const orig = btn.innerHTML;

        const titulo   = $id('proj-titulo')?.value.trim();
        const descricao= $id('proj-descricao')?.value.trim() || '';
        const urlExt   = $id('proj-url')?.value.trim()       || '';
        const file     = $id('proj-file-input')?.files?.[0];

        if (!titulo) {
            JKFG.Toast.show('Informe o título do projeto.', 'warn');
            return;
        }
        if (!DB) {
            JKFG.Toast.show('Sistema offline.', 'error');
            return;
        }

        try {
            btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> PUBLICANDO...';
            btn.disabled  = true;

            let imageUrl = urlExt;

            /* Upload via Storage se arquivo selecionado */
            if (this._imageMode === 'upload' && file) {
                try {
                    imageUrl = await JKFG.CMS.uploadImage(file, 'galeria');
                } catch (uploadErr) {
                    JKFG.log(`Gallery upload warn: ${uploadErr.message}`, 'warn');
                    JKFG.Toast.show('Falha no upload. Projeto será salvo sem imagem.', 'warn', 5000);
                    imageUrl = null;
                }
            }

            /* Payload completo — tenta 'titulo' primeiro (nome ideal),
               inclui também 'nome' para tabelas criadas com esse campo */
            const payload = {
                titulo,
                nome: titulo,          /* fallback para coluna 'nome' com NOT NULL */
                ...(descricao && { descricao }),
                ...(imageUrl  && { imagem_url: imageUrl }),
                created_at: new Date().toISOString(),
            };

            let insertError = null;

            /* Tentativa 1 — payload completo */
            const res1 = await DB.from('projetos').insert([payload]);
            insertError = res1.error;

            /* Tentativa 2 — se a coluna se chama apenas 'nome' (sem 'titulo'),
               envia só com 'nome' para não conflitar */
            if (insertError?.message?.includes("column \"titulo\"") ||
                insertError?.message?.includes("column 'titulo'")) {
                JKFG.log('Gallery: tabela usa "nome" em vez de "titulo" — ajustando payload.', 'warn');
                const payloadNome = {
                    nome: titulo,
                    ...(descricao && { descricao }),
                    ...(imageUrl  && { imagem_url: imageUrl }),
                    created_at: new Date().toISOString(),
                };
                const res2 = await DB.from('projetos').insert([payloadNome]);
                insertError = res2.error;
            }

            /* Tentativa 3 — colunas extras ausentes, salva mínimo possível */
            if (insertError?.message?.includes('column')) {
                JKFG.log(
                    'Gallery: colunas ausentes em projetos — salvando mínimo. ' +
                    'SQL recomendado: ALTER TABLE projetos RENAME COLUMN nome TO titulo; ' +
                    'ADD COLUMN IF NOT EXISTS descricao TEXT; ADD COLUMN IF NOT EXISTS imagem_url TEXT;',
                    'warn'
                );
                /* Tenta com nome, tenta com titulo — aceita qualquer um */
                const minimal = { created_at: new Date().toISOString() };
                try { minimal.nome = titulo; } catch (_) {}
                const res3 = await DB.from('projetos').insert([minimal]);
                insertError = res3.error;
            }

            if (insertError) throw insertError;

            JKFG.Toast.show('PROJETO PUBLICADO NA GALERIA!', 'success');
            JKFG.Modal.close('modal-add-projeto');
            form.reset();
            this.updateFileLabel({ files: [] });

            /* Recarrega galeria se estiver visível */
            if (JKFG.state.activePage === 'gallery') this.load();

        } catch (err) {
            JKFG.log(`Gallery add ERRO: ${err.message}`, 'error');
            JKFG.Toast.show(err.message, 'error', 7000);
        } finally {
            btn.innerHTML = orig;
            btn.disabled  = false;
        }
    },
};

/* ============================================================
   SEÇÃO 12 — TRACKER (rastreamento de projeto pelo cliente)
   ============================================================ */
JKFG.Tracker = {
    statusMap: {
        yellow: { step: 2, label: 'EM ANÁLISE TÉCNICA'    },
        blue:   { step: 4, label: 'EM EXECUÇÃO'           },
        green:  { step: 5, label: 'FINALIZADO / ENTREGUE' },
        red:    { step: 1, label: 'SUSPENSO / CANCELADO'  },
    },

    async search() {
        const input  = $id('track-id');
        const result = $id('tracker-result');
        const btn    = $id('btn-track-search');
        if (!input || !result || !btn) return;

        const id = input.value.trim().toUpperCase();

        /* Valida formato JK-XXXXXX sem expor CPF */
        if (!/^JK-[A-Z0-9]{6}$/.test(id)) {
            JKFG.Toast.show('Código inválido. Use o formato: JK-A1B2C3', 'warn');
            input.focus();
            return;
        }

        const orig = btn.innerHTML;
        try {
            btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> BUSCANDO...';
            btn.disabled  = true;

            if (!DB) throw new Error('Sistema offline.');

            const { data, error } = await DB
                .from('leads')
                .select('id_projeto,status,resposta_admin,tipo,created_at')
                .eq('id_projeto', id)
                .single();

            if (error || !data) throw new Error('Código não encontrado no sistema.');

            this._renderStatus(data, result);
            JKFG.log(`Tracker: projeto ${id} localizado.`, 'success');

        } catch (err) {
            JKFG.log(`Tracker ERRO: ${err.message}`, 'error');
            this._renderError(result, err.message);
        } finally {
            btn.innerHTML = orig;
            btn.disabled  = false;
        }
    },

    _renderStatus(project, container) {
        const info = this.statusMap[project.status] || this.statusMap.yellow;
        container.style.display = 'block';

        /* Dot e título */
        const dot   = $id('status-indicator-dot');
        const title = $id('status-title');
        if (dot)   { dot.className = ''; dot.classList.add('status-dot', project.status); }
        if (title) JKFG.Utils.safeText(title, info.label);

        /* Steps */
        $all('.status-steps .step').forEach(s => {
            s.classList.toggle('active', parseInt(s.dataset.step) <= info.step);
        });

        /* Resposta do engenheiro */
        const resp = $id('response-text');
        if (resp) JKFG.Utils.safeText(resp,
            project.resposta_admin || 'Aguardando avaliação técnica do especialista...'
        );
    },

    _renderError(container, msg) {
        container.style.display = 'block';
        container.innerHTML = `
            <div style="padding:30px;text-align:center;border:1px solid var(--neon-red);border-radius:4px;background:rgba(255,42,109,0.05);">
                <i class="fas fa-exclamation-triangle" style="font-size:2.5rem;color:var(--neon-red);display:block;margin-bottom:15px;"></i>
                <h4 style="color:#fff;margin-bottom:10px;">CÓDIGO NÃO LOCALIZADO</h4>
                <p style="color:var(--text-muted);">Verifique o código e tente novamente.</p>
            </div>`;
    },
};

/* ============================================================
   SEÇÃO 13 — FORMULÁRIOS DE LEADS (orçamento · agendamento)
   ============================================================ */
JKFG.Order = {
    async handleSubmit(event, tipo) {
        event.preventDefault();
        const form   = event.target;
        const btn    = form.querySelector('button[type="submit"]');
        const orig   = btn.innerHTML;
        const fd     = new FormData(form);
        const pid    = JKFG.Utils.generateProjectID();

        /* Validação mínima */
        const nome    = fd.get('nome')?.trim();
        const contato = fd.get('contato')?.trim();
        if (!nome || !contato) {
            JKFG.Toast.show('Preencha nome e contato para continuar.', 'warn');
            return;
        }

        try {
            btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> PROCESSANDO...';
            btn.disabled  = true;

            /* Upload de foto de referência (apenas no orçamento) */
            let fotoUrl = null;
            if (tipo === 'orcamento') {
                const fileEl = form.querySelector('input[type="file"]');
                if (fileEl?.files?.[0]) {
                    try {
                        fotoUrl = await JKFG.CMS.uploadImage(fileEl.files[0], 'orcamentos');
                    } catch (uploadErr) {
                        JKFG.log(`Order upload warn: ${uploadErr.message}`, 'warn');
                    }
                }
            }

            if (!DB) throw new Error('Sistema offline. Configure o Supabase.');

            /* Monta o contexto completo da mensagem para não perder dados
               caso colunas opcionais ainda não existam no banco */
            const dataReserva    = fd.get('data_reserva')       || null;
            const categoriaServ  = fd.get('categoria_servico')  || null;
            const servicoAgend   = fd.get('servico_agendado')   || null;
            const msgBase        = fd.get('mensagem')?.trim()   || '';

            /* Compõe mensagem enriquecida para fallback */
            const msgCompleta = [
                msgBase || servicoAgend || categoriaServ || '',
                dataReserva ? `Data solicitada: ${dataReserva}` : '',
                categoriaServ && !msgBase ? `Serviço: ${categoriaServ}` : '',
            ].filter(Boolean).join(' | ');

            /* Payload completo (ideal — requer colunas no banco) */
            const payload = {
                id_projeto:        pid,
                nome,
                contato,
                mensagem:          msgCompleta || tipo,
                tipo,
                status:            'yellow',
                resposta_admin:    null,
                created_at:        new Date().toISOString(),
                /* Colunas opcionais — adicionadas apenas se não nulas */
                ...(categoriaServ && { categoria_servico: categoriaServ }),
                ...(dataReserva   && { data_reserva: dataReserva }),
                ...(fotoUrl       && { foto_referencia: fotoUrl }),
            };

            let insertError = null;

            /* Tentativa 1: payload completo */
            const res1 = await DB.from('leads').insert([payload]);
            insertError = res1.error;

            /* Tentativa 2: se colunas opcionais não existem, envia só as essenciais */
            if (insertError && insertError.message?.includes('column')) {
                JKFG.log(`Order: colunas opcionais ausentes no banco — retentando com payload mínimo.`, 'warn');
                const payloadMinimo = {
                    id_projeto:  pid,
                    nome,
                    contato,
                    mensagem:    msgCompleta || tipo,
                    tipo,
                    status:      'yellow',
                    created_at:  new Date().toISOString(),
                };
                const res2 = await DB.from('leads').insert([payloadMinimo]);
                insertError = res2.error;
            }

            if (insertError) throw insertError;

            /* Sucesso */
            form.reset();
            JKFG.Modal.close(`modal-${tipo}`);
            this._showSuccess(pid);
            JKFG.log(`Order [${tipo}] criado: ${pid}`, 'success');

            /* Atualiza painel admin se estiver aberto */
            if (JKFG.state.sessionActive) JKFG.Admin.refresh();

        } catch (err) {
            JKFG.log(`Order ERRO: ${err.message}`, 'error');
            JKFG.Toast.show('Falha ao enviar solicitação. Tente novamente.', 'error');
        } finally {
            btn.innerHTML = orig;
            btn.disabled  = false;
        }
    },

    _showSuccess(pid) {
        const codeEl = $id('display-tracker-code');
        if (codeEl) {
            codeEl.textContent = pid; // textContent → sem XSS
            JKFG.Modal.open('modal-sucesso');
        } else {
            alert(`Solicitação registrada!\nSeu código de rastreio: ${pid}`);
        }
    },

    async copyCode() {
        const code = $id('display-tracker-code')?.textContent?.trim() || '';
        if (!code) return;
        try {
            await navigator.clipboard.writeText(code);
            JKFG.Toast.show('Código copiado para a área de transferência!', 'success');
        } catch {
            /* fallback para browsers sem Clipboard API */
            const ta = Object.assign(document.createElement('textarea'),
                { value: code, style: 'position:fixed;opacity:0' });
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
            JKFG.Toast.show('Código copiado!', 'success');
        } finally {
            JKFG.Modal.close('modal-sucesso');
        }
    },
};

/* ============================================================
   SEÇÃO 14 — CMS (cadastro de produto — admin)
   ============================================================ */
JKFG.CMS = {
    imageMode: 'upload', // 'upload' | 'url'

    setImageMode(mode) {
        this.imageMode = mode;
        const isUp = mode === 'upload';

        const cUp  = $id('container-upload');
        const cUrl = $id('container-url');
        const tUp  = $id('tab-upload');
        const tUrl = $id('tab-url');

        if (cUp)  cUp.style.display  = isUp ? 'flex' : 'none';
        if (cUrl) cUrl.style.display = isUp ? 'none' : 'block';
        if (tUp)  { tUp.classList.toggle('active', isUp);  tUp.setAttribute('aria-selected',  isUp); }
        if (tUrl) { tUrl.classList.toggle('active', !isUp); tUrl.setAttribute('aria-selected', !isUp); }
    },

    updateFileLabel(input) {
        const label = $id('file-label');
        if (!label) return;
        if (input.files?.[0]) {
            label.textContent = `✓  ${input.files[0].name}`;
            label.style.color = 'var(--neon-green)';
        } else {
            label.textContent = 'CLIQUE AQUI PARA SELECIONAR A FOTO';
            label.style.color = '';
        }
    },

    async uploadImage(file, folder) {
        if (!file || !DB) return null;

        /* Validação de tipo MIME real */
        const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
        if (!allowed.includes(file.type))
            throw new Error('Tipo inválido. Use JPG, PNG, WebP ou GIF.');
        if (file.size > 5 * 1024 * 1024)
            throw new Error('Arquivo muito grande. Limite: 5 MB.');

        const ext    = file.name.split('.').pop().toLowerCase();
        const name   = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
        const bucket = folder === 'vitrine' ? 'produtos-jkfg' : 'jkfg-storage';

        const { error } = await DB.storage.from(bucket)
            .upload(name, file, { cacheControl: '3600', upsert: false });

        if (error) {
            /* Bucket não existe no Supabase Storage → orienta o usuário */
            if (error.message?.toLowerCase().includes('bucket') ||
                error.statusCode === 400 || error.statusCode === 404) {
                throw new Error(
                    'BUCKET NÃO CONFIGURADO: Acesse o painel Supabase → Storage ' +
                    '→ New Bucket → nome: "' + bucket + '" → Public. ' +
                    'Enquanto isso use a aba "LINK EXTERNO" para informar a URL da imagem.'
                );
            }
            throw new Error('Upload falhou: ' + error.message);
        }

        const { data } = DB.storage.from(bucket).getPublicUrl(name);
        return data.publicUrl;
    },

    async handleSubmit(event) {
        event.preventDefault();
        const form = event.target;
        const btn  = form.querySelector('button[type="submit"]');
        const orig = btn.innerHTML;

        const nome      = $id('prod-nome')?.value.trim();
        const sku       = $id('prod-sku')?.value.trim()   || '';
        const marca     = $id('prod-marca')?.value.trim() || '';
        const categoria = $id('prod-categoria')?.value    || '';
        const preco     = parseFloat($id('prod-preco')?.value)   || 0;
        const estoque   = parseInt($id('prod-estoque')?.value)   || 0;
        const descricao = $id('prod-desc')?.value.trim()  || '';
        const urlExt    = $id('prod-url')?.value.trim()   || '';
        const file      = $id('file-input')?.files?.[0];

        if (!nome) { JKFG.Toast.show('Informe o nome do produto.', 'warn'); return; }
        if (!DB)   { JKFG.Toast.show('Sistema offline.', 'error'); return; }

        try {
            btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> SALVANDO...';
            btn.disabled  = true;

            let imageUrl  = urlExt;
            let warnUpload = false;

            if (this.imageMode === 'upload') {
                if (file) {
                    try {
                        imageUrl = await this.uploadImage(file, 'vitrine');
                    } catch (uploadErr) {
                        /* Upload falhou (ex: bucket não existe)
                           Salva o produto sem imagem e avisa o usuário */
                        JKFG.log(`CMS UPLOAD WARN: ${uploadErr.message}`, 'warn');
                        imageUrl   = null;
                        warnUpload = uploadErr.message;
                    }
                }
                /* Se não selecionou arquivo, salva sem imagem normalmente */
            }

            /* ── Payload completo (requer todas as colunas no banco) ── */
            const payloadCompleto = {
                nome,
                preco,
                ...(sku       && { sku }),
                ...(marca     && { marca }),
                ...(categoria && { categoria }),
                ...(estoque   && { estoque }),
                ...(descricao && { descricao }),
                ...(imageUrl  && { imagem_url: imageUrl }),
            };

            let insertError = null;

            /* Tentativa 1 — payload completo */
            const res1 = await DB.from('produtos').insert([payloadCompleto]);
            insertError = res1.error;

            /* Tentativa 2 — se o banco reclamar de coluna inexistente,
               reenvia só nome e preço (colunas mínimas obrigatórias) */
            if (insertError?.message?.includes('column')) {
                JKFG.log(
                    'CMS: colunas extras ausentes na tabela — salvando com payload mínimo. ' +
                    'Execute o SQL de migração no Supabase para habilitar todos os campos.',
                    'warn'
                );
                const res2 = await DB.from('produtos').insert([{ nome, preco }]);
                insertError = res2.error;
            }

            if (insertError) throw insertError;

            /* ── Produto salvo ── */
            JKFG.Modal.closeProduct();
            form.reset();
            this.updateFileLabel({ files: [] });
            await JKFG.Store.load();

            if (warnUpload) {
                JKFG.Toast.show(
                    'Produto salvo SEM imagem. Configure o Storage no Supabase para habilitar uploads.',
                    'warn', 8000
                );
            } else {
                JKFG.Toast.show('PRODUTO ADICIONADO COM SUCESSO!', 'success');
            }

        } catch (err) {
            JKFG.log(`CMS ERRO: ${err.message}`, 'error');
            JKFG.Toast.show(err.message, 'error', 7000);
        } finally {
            btn.innerHTML = orig;
            btn.disabled  = false;
        }
    },
};

/* ============================================================
   SEÇÃO 15 — PAINEL ADMIN
   ============================================================ */
JKFG.Admin = {
    async refresh() {
        if (!JKFG.state.sessionActive || !DB) return;
        try {
            const { data, error } = await DB
                .from('leads')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) throw error;
            JKFG.state.leads = data || [];
            this.renderLeadsTable();
            this.updateStats();
            JKFG.log(`Admin: ${JKFG.state.leads.length} leads carregados.`, 'success');
        } catch (err) {
            JKFG.log(`Admin ERRO: ${err.message}`, 'error');
            JKFG.Toast.show('Falha ao carregar leads.', 'error');
        }
    },

    renderLeadsTable() {
        const tbody = $id('leads-list-container'); // ID correto do HTML
        if (!tbody) { JKFG.log('Admin: #leads-list-container não encontrado.', 'error'); return; }

        const leads = JKFG.state.leads || [];
        tbody.innerHTML = '';

        if (!leads.length) {
            const tr = document.createElement('tr');
            const td = document.createElement('td');
            td.colSpan = 5;
            td.style.cssText = 'text-align:center;color:var(--text-muted);padding:40px;font-family:var(--font-tech);letter-spacing:1px;';
            td.textContent = 'NENHUMA SOLICITAÇÃO NA FILA.';
            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }

        const frag = document.createDocumentFragment();
        leads.forEach(lead => {
            const tr = document.createElement('tr');

            /* Status */
            const tdSt = document.createElement('td');
            const badge = document.createElement('span');
            badge.className = `status-badge ${lead.status || 'yellow'}`;
            badge.textContent = (lead.status || 'yellow').toUpperCase();
            tdSt.appendChild(badge);

            /* Cliente */
            const tdNome = document.createElement('td');
            tdNome.textContent = lead.nome || '—';

            /* Serviço */
            const tdServ = document.createElement('td');
            const srv = lead.mensagem || lead.tipo || '—';
            tdServ.textContent = srv.length > 45 ? srv.slice(0, 45) + '…' : srv;

            /* Data */
            const tdData = document.createElement('td');
            tdData.textContent = lead.created_at
                ? new Date(lead.created_at).toLocaleDateString('pt-BR')
                : '—';

            /* Ações */
            const tdAc = document.createElement('td');
            tdAc.className = 'table-actions';

            const btnEdit = document.createElement('button');
            btnEdit.className = 'edit';
            btnEdit.title = 'Analisar e Responder';
            btnEdit.setAttribute('aria-label', `Analisar lead de ${lead.nome}`);
            btnEdit.innerHTML = '<i class="fas fa-terminal"></i>';
            btnEdit.addEventListener('click', () => JKFG.Admin.openResponseModal(lead.id_projeto));

            tdAc.appendChild(btnEdit);

            if (lead.foto_referencia) {
                const linkFoto = document.createElement('a');
                linkFoto.href   = lead.foto_referencia;
                linkFoto.target = '_blank';
                linkFoto.rel    = 'noopener noreferrer';
                linkFoto.title  = 'Ver foto de referência';
                linkFoto.setAttribute('aria-label', 'Abrir foto de referência');
                linkFoto.innerHTML = '<i class="fas fa-image"></i>';
                tdAc.appendChild(linkFoto);
            }

            tr.append(tdSt, tdNome, tdServ, tdData, tdAc);
            frag.appendChild(tr);
        });

        tbody.appendChild(frag);
    },

    updateStats() {
        const leads = JKFG.state.leads || [];
        const pending   = leads.filter(l => l.status === 'yellow').length;
        const scheduled = leads.filter(l => l.tipo === 'agendamento').length;
        const rta       = leads.filter(l => l.status === 'green').length;

        JKFG.Utils.safeText($id('count-leads'),        pending);   // LEADS PENDENTES
        JKFG.Utils.safeText($id('count-agendamentos'), scheduled); // AGENDAMENTOS
        JKFG.Utils.safeText($id('count-rta'),          rta);       // RTA REALIZADOS
    },

    openResponseModal(id_projeto) {
        const lead = (JKFG.state.leads || []).find(l => l.id_projeto === id_projeto);
        if (!lead) { JKFG.Toast.show('Lead não encontrado.', 'error'); return; }

        /* IDs corretos conforme o HTML */
        const elId     = $id('reply-lead-id');       // hidden input
        const elStatus = $id('reply-status-select'); // select
        const elMsg    = $id('reply-message');       // textarea

        if (elId)     elId.value     = lead.id_projeto;
        if (elStatus) elStatus.value = lead.status || 'yellow';
        if (elMsg)    elMsg.value    = lead.resposta_admin || '';

        JKFG.Modal.open('modal-resposta-admin');
    },

    async submitResponse(event) {
        event.preventDefault();
        const form = event.target;
        const btn  = form.querySelector('button[type="submit"]');
        const orig = btn.innerHTML;

        const id_projeto = $id('reply-lead-id')?.value;
        const resposta   = $id('reply-message')?.value?.trim();
        const status     = $id('reply-status-select')?.value;

        if (!id_projeto) { JKFG.Toast.show('ID do lead não encontrado.', 'error'); return; }
        if (!DB) { JKFG.Toast.show('Sistema offline.', 'error'); return; }

        try {
            btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> ATUALIZANDO...';
            btn.disabled  = true;

            const { error } = await DB
                .from('leads')
                .update({ resposta_admin: resposta, status })
                .eq('id_projeto', id_projeto);

            if (error) throw error;

            JKFG.Toast.show('PROJETO ATUALIZADO COM SUCESSO!', 'success');
            JKFG.Modal.close('modal-resposta-admin');
            await this.refresh(); // Recarrega tabela

        } catch (err) {
            JKFG.log(`Admin submitResponse ERRO: ${err.message}`, 'error');
            JKFG.Toast.show('Falha ao atualizar banco de dados.', 'error');
        } finally {
            btn.innerHTML = orig;
            btn.disabled  = false;
        }
    },
};

/* ============================================================
   SEÇÃO 16 — RTA (Real Time Analyzer — análise acústica)
   ============================================================ */
JKFG.RTA = {
    _audioCtx:  null,
    _analyser:  null,
    _source:    null,
    _raf:       null,
    _dataArray: null,    // Uint8Array reutilizável (PERF)
    _canvases:  [],      // array de { ctx, W, H, gradient }

    async init() {
        if (this._audioCtx) {
            /* Já inicializado — apenas retoma se pausado */
            if (this._audioCtx.state === 'suspended') await this._audioCtx.resume();
            this.start();
            return;
        }

        JKFG.log('RTA: solicitando microfone...');
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });

            this._audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            this._analyser = this._audioCtx.createAnalyser();
            this._source   = this._audioCtx.createMediaStreamSource(stream);

            this._analyser.fftSize               = 256;
            this._analyser.smoothingTimeConstant = 0.82;
            this._source.connect(this._analyser);

            /* Uint8Array alocado UMA vez (PERF-1) */
            this._dataArray = new Uint8Array(this._analyser.frequencyBinCount);

            this._setupCanvases();
            this.start();

            /* Atualiza UI */
            JKFG.Utils.safeText($id('rta-status'), 'MIC: ATIVO');
            const btnRTA = $id('btn-start-rta');
            if (btnRTA) { btnRTA.textContent = 'PARAR CAPTURA'; btnRTA.setAttribute('aria-pressed', 'true'); }

            JKFG.log('RTA: motor acústico online.', 'success');

        } catch (err) {
            JKFG.log(`RTA ERRO: ${err.message}`, 'error');
            JKFG.Toast.show('Permita o acesso ao microfone para usar o RTA.', 'warn');
            JKFG.Utils.safeText($id('rta-status'), 'MIC: NEGADO');
        }
    },

    _setupCanvases() {
        this._canvases = [];
        const dpr = window.devicePixelRatio || 1; // PERF-3 DPI

        ['rta-canvas', 'rta-canvas-showroom'].forEach(id => {
            const canvas = $id(id);
            if (!canvas) return;

            const W = canvas.clientWidth  || 600;
            const H = canvas.clientHeight || 220;
            canvas.width  = W * dpr;
            canvas.height = H * dpr;

            const ctx = canvas.getContext('2d');
            ctx.scale(dpr, dpr);

            /* Gradient criado UMA vez por canvas (PERF-2) */
            const grad = ctx.createLinearGradient(0, H, 0, 0);
            grad.addColorStop(0,    '#04040f');
            grad.addColorStop(0.35, '#001a99');
            grad.addColorStop(0.7,  '#00f3ff');
            grad.addColorStop(1,    '#bc13fe');

            this._canvases.push({ ctx, W, H, grad });
        });
    },

    start() {
        if (!this._analyser || JKFG.state.rtaActive) return;
        JKFG.state.rtaActive = true;
        this._renderFrame();
    },

    stop() {
        JKFG.state.rtaActive = false;
        if (this._raf) { cancelAnimationFrame(this._raf); this._raf = null; }
        this._canvases.forEach(({ ctx, W, H }) => ctx.clearRect(0, 0, W, H));

        JKFG.Utils.safeText($id('rta-status'), 'MIC: STANDBY');
        const btnRTA = $id('btn-start-rta');
        if (btnRTA) { btnRTA.textContent = 'ATIVAR CAPTURA'; btnRTA.setAttribute('aria-pressed', 'false'); }

        JKFG.log('RTA: captura pausada.');
    },

    toggle() {
        JKFG.state.rtaActive ? this.stop() : this.init();
    },

    _renderFrame() {
        if (!JKFG.state.rtaActive) return;

        /* Reutiliza buffer (PERF-1) */
        this._analyser.getByteFrequencyData(this._dataArray);
        const buf = this._dataArray;
        const len = buf.length;

        this._canvases.forEach(({ ctx, W, H, grad }) => {
            ctx.clearRect(0, 0, W, H);
            const barW = Math.max(2, (W / len) * 2.2);
            let x = 0;

            for (let i = 0; i < len; i++) {
                const barH = buf[i] * (H / 255);
                ctx.fillStyle = grad; // Reutiliza gradient (PERF-2)
                ctx.fillRect(x, H - barH, barW, barH);

                /* Ponto brilhante no topo */
                if (barH > 4) {
                    ctx.fillStyle = 'rgba(255,255,255,0.85)';
                    ctx.fillRect(x, H - barH - 2, barW, 2);
                }
                x += barW + 2;
            }
        });

        this._raf = requestAnimationFrame(() => this._renderFrame());
    },
};

/* Guard de visibilidade — pausa o RTA ao minimizar a aba */
document.addEventListener('visibilitychange', () => {
    if (document.hidden && JKFG.state.rtaActive) {
        JKFG.RTA.stop();
        JKFG.log('RTA: pausado (aba oculta).', 'warn');
    }
});

/* ============================================================
   SEÇÃO 17 — SHOWROOM (modo imersivo fullscreen)
   ============================================================ */
JKFG.Showroom = {
    _carouselTimer: null,
    _currentSlide:  0,

    activate() {
        JKFG.state.showroomActive = true;
        document.body.style.overflow = 'hidden';

        /* Inicia RTA se não estiver rodando */
        if (!JKFG.state.rtaActive) JKFG.RTA.init();

        /* Carrossel das fotos */
        this._startCarousel();

        JKFG.log('Showroom: modo imersivo ativo.', 'success');
    },

    deactivate(redirect = true) {
        JKFG.state.showroomActive = false;
        document.body.style.overflow = '';
        JKFG.RTA.stop();
        clearInterval(this._carouselTimer);
        JKFG.log('Showroom: encerrado.');
        if (redirect) JKFG.Router.navigate('admin');
    },

    _startCarousel() {
        const cards = $all('#showroom-carousel .showroom-card');
        if (cards.length < 2) return;

        clearInterval(this._carouselTimer);
        this._currentSlide = 0;

        this._carouselTimer = setInterval(() => {
            cards[this._currentSlide].classList.remove('active');
            this._currentSlide = (this._currentSlide + 1) % cards.length;
            cards[this._currentSlide].classList.add('active');
        }, 4000);
    },
};

/* ============================================================
   SEÇÃO 18 — EVENT DELEGATION CENTRAL
   Todos os clicks, submits e changes do app passam por aqui.
   Elimina 100% dos onclick/onsubmit inline do HTML.
   ============================================================ */
JKFG.Events = {
    init() {
        /* ── Clicks globais ── */
        document.addEventListener('click', e => this._onClick(e));

        /* ── Submits de formulários ── */
        document.addEventListener('submit', e => this._onSubmit(e));

        /* ── Change (file inputs) ── */
        document.addEventListener('change', e => {
            if (e.target.id === 'file-input')      JKFG.CMS.updateFileLabel(e.target);
            if (e.target.id === 'proj-file-input') JKFG.Gallery.updateFileLabel(e.target);
        });

        /* ── Input com debounce (busca) ── */
        const debouncedSearch = JKFG.Utils.debounce(val => JKFG.Store.search(val), 280);
        document.addEventListener('input', e => {
            if (e.target.id === 'product-search') debouncedSearch(e.target.value);
        });

        /* ── Escape fecha modais ── */
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                JKFG.Modal.closeAll();
                if ($id('admin-modal-overlay')?.style.display !== 'none') JKFG.Modal.closeProduct();
                if (JKFG.state.showroomActive) JKFG.Showroom.deactivate();
            }
        });

        /* ── Backdrop: fechar modal ao clicar fora do conteúdo ── */
        $all('.modal-overlay').forEach(overlay => {
            overlay.addEventListener('click', e => {
                if (e.target === overlay) JKFG.Modal.close(overlay.id);
            });
        });
        /* ── Backdrop do modal de produto ── */
        const adminOverlay = $id('admin-modal-overlay');
        if (adminOverlay) {
            adminOverlay.addEventListener('click', e => {
                if (e.target === adminOverlay) JKFG.Modal.closeProduct();
            });
        }

        /* ── Scroll Indicator (Enter via teclado) ── */
        const scrollInd = $qs('.scroll-indicator');
        if (scrollInd) {
            scrollInd.addEventListener('keydown', e => {
                if (e.key === 'Enter' || e.key === ' ') JKFG.Router.navigate('store');
            });
        }

        JKFG.log('Events: delegation layer ativa.');
    },

    _onClick(e) {
        const t = e.target;

        /* ── 1. Navegação via data-nav ── */
        const navEl = t.closest('[data-nav]');
        if (navEl) {
            e.preventDefault();
            JKFG.Router.navigate(navEl.dataset.nav);
            return;
        }

        /* ── 2. Fechar modal via data-close-modal ── */
        const closeEl = t.closest('[data-close-modal]');
        if (closeEl) {
            JKFG.Modal.close(closeEl.dataset.closeModal);
            return;
        }

        /* ── 3. Filtros de categoria (chips) ── */
        const chipEl = t.closest('.chip[data-filter]');
        if (chipEl) {
            JKFG.Store.filter(chipEl.dataset.filter);
            return;
        }

        /* ── 4. Botões por ID específico ── */
        const btn = t.closest('button, a[id]');
        if (!btn) return;

        switch (btn.id) {

            /* Header — acesso admin */
            case 'btn-admin-access':
                JKFG.state.sessionActive
                    ? JKFG.Router.navigate('admin')
                    : JKFG.Modal.open('modal-login-admin');
                break;

            /* Home — orçamento */
            case 'btn-open-orcamento':
            case 'btn-orcamento-projeto':
            case 'btn-orcamento-acustico':
                JKFG.Modal.open('modal-orcamento');
                break;

            /* Home — agendamento */
            case 'btn-open-agendamento':
            case 'btn-agendar-rta':
                JKFG.Modal.open('modal-agendamento');
                break;

            /* Vitrine — buscar */
            case 'btn-search':
                JKFG.Store.search($id('product-search')?.value || '');
                break;

            /* Tracker — consultar */
            case 'btn-track-search':
                JKFG.Tracker.search();
                break;

            /* ── Cards de ação do painel admin ── */

            /* Card cyan: Novo Produto */
            case 'btn-admin-add-product':
            /* FAB produto */
            case 'admin-add-product-fab':
                JKFG.Modal.openProduct();
                break;

            /* Card purple: Novo Projeto */
            case 'btn-admin-add-projeto':
            /* FAB galeria */
            case 'admin-add-projeto-fab':
                JKFG.Gallery.openModal();
                break;

            /* Admin — fechar form de produto */
            case 'btn-close-admin-modal':
                JKFG.Modal.closeProduct();
                break;

            /* Admin — entrar no showroom */
            case 'btn-enter-showroom':
                JKFG.Router.navigate('showroom');
                break;

            /* Showroom — sair */
            case 'btn-exit-showroom':
                JKFG.Showroom.deactivate();
                break;

            /* Admin — logout */
            case 'btn-logout':
                if (confirm('Confirma encerramento da sessão?')) JKFG.Auth.logout();
                break;

            /* RTA — toggle ativar/parar */
            case 'btn-start-rta':
                JKFG.RTA.toggle();
                break;

            /* Modal sucesso — copiar código e fechar */
            case 'btn-copy-and-close':
                JKFG.Order.copyCode();
                break;

            /* Upload tabs — produto */
            case 'tab-upload':
                JKFG.CMS.setImageMode('upload');
                break;
            case 'tab-url':
                JKFG.CMS.setImageMode('url');
                break;

            /* Upload tabs — projeto galeria */
            case 'tab-proj-upload':
                JKFG.Gallery.setImageMode('upload');
                break;
            case 'tab-proj-url':
                JKFG.Gallery.setImageMode('url');
                break;

            /* Drop zone — fallback desktop: clique no ícone/texto dispara o input
               Em mobile o input overlay já captura o toque diretamente */
            case 'container-upload':
                if (t.id !== 'file-input' && !t.closest('input')) {
                    $id('file-input')?.click();
                }
                break;
            case 'container-proj-upload':
                if (t.id !== 'proj-file-input' && !t.closest('input')) {
                    $id('proj-file-input')?.click();
                }
                break;

            /* Reset do form de produto */
            case 'btn-form-reset':
                JKFG.CMS.updateFileLabel({ files: [] });
                JKFG.CMS.setImageMode('upload');
                break;

            default:
                break;
        }
    },

    _onSubmit(e) {
        switch (e.target.id) {

            case 'form-login-admin':
                e.preventDefault();
                this._handleLoginSubmit(e.target);
                break;

            case 'form-orcamento':
                e.preventDefault();
                JKFG.Order.handleSubmit(e, 'orcamento');
                break;

            case 'form-agendamento':
                e.preventDefault();
                JKFG.Order.handleSubmit(e, 'agendamento');
                break;

            case 'form-resposta-admin':
                e.preventDefault();
                JKFG.Admin.submitResponse(e);
                break;

            case 'form-add-projeto':
                e.preventDefault();
                JKFG.Gallery.handleAdd(e);
                break;

            case 'form-cadastro-produto':
                e.preventDefault();
                JKFG.CMS.handleSubmit(e);
                break;

            default:
                break;
        }
    },

    async _handleLoginSubmit(form) {
        const btn  = form.querySelector('button[type="submit"]');
        const orig = btn.innerHTML;
        const email = form.admin_email?.value?.trim();
        const pass  = form.admin_password?.value;

        if (!email || !pass) {
            JKFG.Toast.show('Preencha e-mail e senha.', 'warn');
            return;
        }

        try {
            btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> AUTENTICANDO...';
            btn.disabled  = true;

            await JKFG.Auth.login(email, pass);

            JKFG.Modal.close('modal-login-admin');
            JKFG.Toast.show('BEM-VINDO AO SISTEMA, ENGENHEIRO.', 'success');
            form.reset();
            JKFG.Router.navigate('admin');

        } catch (err) {
            JKFG.log(`Login ERRO: ${err.message}`, 'error');
            JKFG.Toast.show('Credenciais inválidas. Tente novamente.', 'error');
        } finally {
            btn.innerHTML = orig;
            btn.disabled  = false;
        }
    },
};

/* ============================================================
   SEÇÃO 18-B — SECURITY GUARD
   Detecta tentativas de acesso indevido ao painel admin via
   console ou manipulação direta do DOM/URL.
   Aviso na 1ª tentativa → bloqueio de interface na 2ª.
   OBS: proteção real é o RLS do Supabase. Esta camada é
        dissuasão de frontend — um usuário técnico pode
        limpar o localStorage, mas não consegue dados sem auth.
   ============================================================ */
JKFG.Security = {
    _KEY_ATTEMPTS: 'jkfg_sec_attempts',
    _KEY_BLOCKED:  'jkfg_sec_blocked',
    _MAX_ATTEMPTS: 2,
    _devtoolsOpen: false,
    _checkInterval: null,

    init() {
        /* Se já estava bloqueado numa sessão anterior, reaplica */
        if (this._isBlocked()) {
            this._renderBlock('Acesso bloqueado neste dispositivo.');
            return;
        }
        this._patchRouter();
        this._patchModal();
        this._watchDevtools();
        JKFG.log('Security: guard ativo.');
    },

    /* ── Intercepta tentativas de navegar para /admin sem sessão ── */
    _patchRouter() {
        const originalNavigate = JKFG.Router.navigate.bind(JKFG.Router);
        JKFG.Router.navigate = function(route) {
            const key = String(route).replace(/^#/, '').replace(/^view-/, '');
            if (key === 'admin' && !JKFG.state.sessionActive) {
                /* Tentativa legítima → abre login normalmente */
                JKFG.Modal.open('modal-login-admin');
                return;
            }
            return originalNavigate(route);
        };
    },

    /* ── Intercepta tentativas de abrir modais admin sem sessão ── */
    _patchModal() {
        const originalOpen = JKFG.Modal.open.bind(JKFG.Modal);
        JKFG.Modal.open = function(id) {
            const adminModals = [
                'modal-resposta-admin',
            ];
            if (adminModals.includes(id) && !JKFG.state.sessionActive) {
                JKFG.Security.registerAttempt('modal_injection', id);
                return; /* Bloqueia a abertura */
            }
            return originalOpen(id);
        };
    },

    /* ── Detecta DevTools aberto por visitante não autenticado ── */
    _watchDevtools() {
        const THRESHOLD = 160;
        this._checkInterval = setInterval(() => {
            if (JKFG.state.sessionActive) return; /* Ignora admin legítimo */
            const widthDiff  = window.outerWidth  - window.innerWidth;
            const heightDiff = window.outerHeight - window.innerHeight;
            const open = widthDiff > THRESHOLD || heightDiff > THRESHOLD;

            if (open && !this._devtoolsOpen) {
                this._devtoolsOpen = true;
                this.registerAttempt('devtools_open');
            }
            if (!open) this._devtoolsOpen = false;
        }, 1500);
    },

    /* ── Registra tentativa e decide a ação ── */
    registerAttempt(tipo, detalhe = '') {
        if (JKFG.state.sessionActive) return; /* Nunca penaliza admin logado */

        const count = this._incrementCount();
        this._logToSupabase(tipo, detalhe, count);
        JKFG.log(`Security: tentativa suspeita [${tipo}] #${count}`, 'warn');

        if (count === 1) {
            this._showWarning(tipo);
        } else if (count >= this._MAX_ATTEMPTS) {
            this._block(tipo);
        }
    },

    _incrementCount() {
        const n = parseInt(localStorage.getItem(this._KEY_ATTEMPTS) || '0') + 1;
        localStorage.setItem(this._KEY_ATTEMPTS, n);
        return n;
    },

    _isBlocked() {
        return localStorage.getItem(this._KEY_BLOCKED) === '1';
    },

    /* ── Aviso — 1ª tentativa ── */
    _showWarning(tipo) {
        /* Remove overlay anterior se existir */
        document.getElementById('sec-warn-overlay')?.remove();

        const overlay = document.createElement('div');
        overlay.id = 'sec-warn-overlay';
        overlay.style.cssText = `
            position:fixed;inset:0;z-index:99998;
            background:rgba(0,0,0,0.92);
            display:flex;flex-direction:column;
            align-items:center;justify-content:center;
            padding:30px;text-align:center;
            animation:fadeIn .3s ease;
        `;

        overlay.innerHTML = `
            <i class="fas fa-exclamation-triangle"
               style="font-size:3.5rem;color:#ffd700;margin-bottom:20px;
                      filter:drop-shadow(0 0 12px rgba(255,215,0,0.6));"></i>
            <h2 style="font-family:'Orbitron',sans-serif;color:#ffd700;
                       font-size:1.2rem;letter-spacing:2px;margin-bottom:14px;">
                ACESSO NÃO AUTORIZADO
            </h2>
            <p style="color:#b0b8cc;font-family:'Rajdhani',sans-serif;
                      font-size:1rem;letter-spacing:1px;max-width:400px;
                      line-height:1.6;margin-bottom:8px;">
                Esta área é restrita ao administrador do sistema.
                Tentativas de acesso indevido são registradas e monitoradas.
            </p>
            <p style="color:#ff6060;font-family:'Rajdhani',sans-serif;
                      font-size:0.85rem;letter-spacing:1px;margin-bottom:28px;">
                ⚠ Uma nova tentativa bloqueará este dispositivo.
            </p>
            <button id="sec-warn-ok"
                    style="background:transparent;border:1px solid #ffd700;
                           color:#ffd700;padding:12px 32px;cursor:pointer;
                           font-family:'Orbitron',sans-serif;font-size:0.75rem;
                           letter-spacing:2px;border-radius:4px;
                           transition:all .3s;">
                ENTENDIDO
            </button>
        `;

        document.body.appendChild(overlay);

        document.getElementById('sec-warn-ok')?.addEventListener('click', () => {
            overlay.style.opacity = '0';
            overlay.style.transition = 'opacity .4s';
            setTimeout(() => overlay.remove(), 420);
            /* Redireciona para home */
            JKFG.Router.navigate('home');
        });
    },

    /* ── Bloqueio — 2ª tentativa ── */
    _block(tipo) {
        localStorage.setItem(this._KEY_BLOCKED, '1');
        this._renderBlock(
            `Acesso bloqueado após múltiplas tentativas suspeitas (${tipo}).`
        );
    },

    _renderBlock(motivo) {
        /* Para o RTA e qualquer animação em curso */
        if (JKFG.state.rtaActive) JKFG.RTA.stop();
        clearInterval(JKFG.Security._checkInterval);

        /* Remove tudo e exibe tela de bloqueio */
        document.body.innerHTML = `
            <div style="
                position:fixed;inset:0;
                background:#020208;
                display:flex;flex-direction:column;
                align-items:center;justify-content:center;
                padding:30px;text-align:center;
                font-family:'Orbitron',sans-serif;">

                <div style="width:90px;height:90px;border-radius:50%;
                            background:rgba(255,42,109,0.08);
                            border:2px solid rgba(255,42,109,0.4);
                            display:flex;align-items:center;justify-content:center;
                            margin-bottom:28px;
                            box-shadow:0 0 30px rgba(255,42,109,0.2);">
                    <i class="fas fa-ban"
                       style="font-size:2.5rem;color:#ff2a6d;
                              filter:drop-shadow(0 0 8px rgba(255,42,109,0.6));"></i>
                </div>

                <h1 style="color:#ff2a6d;font-size:1.3rem;letter-spacing:3px;
                           margin-bottom:16px;text-shadow:0 0 20px rgba(255,42,109,0.4);">
                    ACESSO BLOQUEADO
                </h1>

                <p style="color:#7a8aaa;font-family:'Rajdhani',sans-serif;
                          font-size:0.95rem;letter-spacing:1px;
                          max-width:380px;line-height:1.7;margin-bottom:10px;">
                    Este dispositivo foi bloqueado por tentativas repetidas
                    de acesso não autorizado ao painel administrativo.
                </p>

                <p style="color:#3a4a6a;font-family:'Rajdhani',sans-serif;
                          font-size:0.75rem;letter-spacing:1px;margin-top:30px;">
                    JKFG SOUND SECURITY SYSTEM — ${new Date().toLocaleString('pt-BR')}
                </p>
            </div>
            <link rel="stylesheet"
                  href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css">
        `;

        JKFG.log(`Security: dispositivo bloqueado — ${motivo}`, 'error');
    },

    /* ── Registra no Supabase (silencioso) ── */
    async _logToSupabase(tipo, detalhe, tentativas) {
        if (!DB) return;
        try {
            await DB.from('security_log').insert([{
                tipo:        tipo,
                tentativas,
                user_agent:  navigator.userAgent,
                fingerprint: this._fingerprint(),
                timestamp:   new Date().toISOString(),
                url:         window.location.href,
            }]);
        } catch (_) { /* Nunca quebra a execução por falha no log */ }
    },

    /* ── Fingerprint leve do dispositivo ── */
    _fingerprint() {
        const s = [
            navigator.userAgent,
            navigator.language,
            screen.width + 'x' + screen.height,
            Intl.DateTimeFormat().resolvedOptions().timeZone,
        ].join('|');
        /* Hash djb2 simples */
        let h = 5381;
        for (let i = 0; i < s.length; i++) {
            h = ((h << 5) + h) ^ s.charCodeAt(i);
        }
        return (h >>> 0).toString(16);
    },

    /* Permite que o admin desbloqueie pelo console (caso legítimo) */
    unlock() {
        localStorage.removeItem(this._KEY_BLOCKED);
        localStorage.removeItem(this._KEY_ATTEMPTS);
        JKFG.log('Security: desbloqueio manual realizado.', 'warn');
        window.location.reload();
    },
};

/* ============================================================
   SEÇÃO 19 — INICIALIZAÇÃO DO SISTEMA (BOOT SEQUENCE)
   ============================================================ */
JKFG.System = {
    _t0: 0,

    _banner() {
        console.log(
            '%c J.K.F.G SOUND %c v3.1 | HIGH-END AUDIO ENGINEERING ',
            'background:#000;color:#00f3ff;font-size:20px;font-weight:900;padding:12px 20px;',
            'background:#080818;color:#aaa;font-size:11px;padding:6px 12px;',
        );
    },

    _globalErrors() {
        window.onerror = (msg, _url, line) => {
            JKFG.log(`ERRO GLOBAL: ${msg} [L${line}]`, 'error');
            return false;
        };
        window.onunhandledrejection = ev => {
            JKFG.log(`PROMISE: ${ev.reason}`, 'warn');
        };
    },

    _dismissLoader() {
        const loader = $id('loader');
        if (loader) {
            /* Usa a classe .hidden definida no CSS */
            loader.classList.add('hidden');
            setTimeout(() => {
                loader.style.display = 'none';
                loader.setAttribute('aria-hidden', 'true');
            }, 900);
        }
        document.body.classList.add('loaded');
    },

    async init() {
        this._t0 = Date.now();
        this._banner();
        this._globalErrors();

        /* 1. Conexão com banco */
        initSupabase();

        /* 2. Verifica sessão existente */
        await JKFG.Auth.checkSession();

        /* 3. Registra todos os event listeners */
        JKFG.Events.init();

        /* 4. Segurança de interface — deve rodar após Events */
        JKFG.Security.init();

        /* 4. Efeitos visuais */
        JKFG.Background.init();
        JKFG.Background.initMouseParallax();
        JKFG.Animate.init();

        /* 5. Router — detecta a hash e renderiza a view correta */
        JKFG.Router.init();

        /* 6. Pré-carrega vitrine em background */
        JKFG.Store.load();

        /* 7. Data mínima nos campos de data */
        JKFG.Utils.setMinDate('age-data');

        /* 8. Dismiss do loader */
        this._dismissLoader();

        JKFG.log(`SISTEMA ONLINE em ${Date.now() - this._t0}ms`, 'success');
    },
};

/* ============================================================
   PONTO DE ENTRADA ÚNICO — aguarda DOM completo
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => JKFG.System.init());