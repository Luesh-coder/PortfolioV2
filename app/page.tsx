import { InkLayers } from '@/components/InkLayers';
import { Nav } from '@/components/Nav';
import { Hero } from '@/components/Hero';
import { About } from '@/components/sections/About';
import { Projects } from '@/components/sections/Projects';
import { Stack } from '@/components/sections/Stack';
import { CareerPath } from '@/components/sections/CareerPath';
import { Contact } from '@/components/sections/Contact';
import { Footer } from '@/components/Footer';

export default function Home() {
  return (
    <>
      <InkLayers />
      <Nav />
      <main id="top">
        <Hero />
        <About />
        <Projects />
        <Stack />
        <CareerPath />
        <Contact />
      </main>
      <Footer />
    </>
  );
}
