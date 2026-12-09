import { Link } from 'react-router-dom';

import { Icon } from '@/components/icons';

type Shortcut = { to: string; icon: string; title: string; body: string };

/** "More ways to explore" band: the main kinds of things students trade. Every item opens filtered results. */
export function ExploreWays() {
  const items: Shortcut[] = [
    { to: '/explore?type=physical_product', icon: 'bag', title: 'Products', body: 'Books, uniforms, gadgets and other student needs' },
    { to: '/explore?type=service', icon: 'wrench', title: 'Services', body: 'Printing, repairs, errands and more' },
    { to: '/explore?type=service&q=tutor', icon: 'graduation', title: 'Tutoring & skills', body: 'Lessons, design work and other student talents' },
  ];
  return <section className="explore-ways" aria-labelledby="explore-ways-title">
    <h2 id="explore-ways-title">More Ways to <span>Explore</span></h2>
    <div className="explore-ways__grid">
      {items.map(item => <Link key={item.title} to={item.to} className="explore-ways__item">
        <span className="explore-ways__icon" aria-hidden="true"><Icon name={item.icon} size={24} /></span>
        <span><strong>{item.title}</strong><small>{item.body}</small></span>
      </Link>)}
    </div>
  </section>;
}
