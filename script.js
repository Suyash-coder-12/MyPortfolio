// Register GSAP ScrollTrigger
gsap.registerPlugin(ScrollTrigger);

// Hero Entrance Animations
const tl = gsap.timeline();

tl.from(".nav-brand", { y: -20, opacity: 0, duration: 0.8, ease: "power3.out" })
  .from(".nav-links a", { y: -20, opacity: 0, duration: 0.5, stagger: 0.1, ease: "power3.out" }, "-=0.6")
  .from(".glitch-text", { y: 50, opacity: 0, duration: 1, ease: "power4.out" }, "-=0.2")
  .from(".sub-headline", { y: 20, opacity: 0, duration: 0.8, ease: "power3.out" }, "-=0.6")
  .from(".image-wrapper", { x: 50, opacity: 0, duration: 1, ease: "power3.out" }, "-=0.8");

// Scroll Animations for Sections
const sections = document.querySelectorAll('.section-container');

sections.forEach(section => {
    // Fade up the section title
    gsap.from(section.querySelector('.section-title'), {
        scrollTrigger: {
            trigger: section,
            start: "top 80%",
            toggleActions: "play none none reverse"
        },
        y: 30,
        opacity: 0,
        duration: 0.6,
        ease: "power2.out"
    });
});

// Stagger Timeline Items
gsap.from(".timeline-item", {
    scrollTrigger: {
        trigger: ".timeline",
        start: "top 75%",
    },
    y: 50,
    opacity: 0,
    duration: 0.6,
    stagger: 0.2,
    ease: "power3.out"
});

// Stagger Project Cards
gsap.from(".project-card", {
    scrollTrigger: {
        trigger: ".project-grid",
        start: "top 80%",
    },
    y: 50,
    opacity: 0,
    duration: 0.6,
    stagger: 0.15,
    ease: "power3.out"
});

// Stagger Bento Boxes
gsap.from(".bento-card, .stat-box", {
    scrollTrigger: {
        trigger: ".bento-grid, .stats-bento",
        start: "top 85%",
    },
    scale: 0.9,
    opacity: 0,
    duration: 0.5,
    stagger: 0.1,
    ease: "back.out(1.7)"
});

// NeuroNova Widget Toggle Logic
const widgetBtn = document.getElementById('widgetToggle');
const chatPanel = document.getElementById('chatPanel');

widgetBtn.addEventListener('click', () => {
    chatPanel.classList.toggle('active');
    
    // Simple icon animation
    if(chatPanel.classList.contains('active')) {
        gsap.to(widgetBtn, { rotation: 90, duration: 0.3 });
    } else {
        gsap.to(widgetBtn, { rotation: 0, duration: 0.3 });
    }
});  