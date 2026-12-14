import React from 'react';
import Link from '@/components/app-link'
import { getRetreatCenters } from '@/lib/serverCenterData';
import { RETREAT_CENTER_BRANCH_CODES } from '@/lib/retreatCenters';
import { Metadata } from 'next';
import { formatCenterUrl } from '@/lib/urlUtils';
import { Center } from '@/lib/types';
import MapSection from '@/components/MapSection';
import { generateOgImageUrl } from '@/lib/ogUtils';
import RetreatPageClient from './RetreatPageClient';
import { logger } from '@/lib/logger';

// Fallback revalidation: 1 day. Sync script triggers on-demand revalidation via /api/revalidate.
export const revalidate = 86400;

export async function generateMetadata(): Promise<Metadata> {
  // Get retreat centers to count them
  const retreatCenters = await getRetreatCenters();
  
  // Count unique states ("across 1 states" read wrong: all retreat centers are in Rajasthan today)
  const uniqueStates = Array.from(new Set(retreatCenters.map(center => center.state).filter(Boolean)));
  const stateCount = uniqueStates.length;
  const centersWord = retreatCenters.length === 1 ? 'retreat center' : 'retreat centers';
  const where =
    stateCount === 1 ? `in ${uniqueStates[0]}, India` : stateCount > 1 ? `across ${stateCount} states in India` : 'in India';
  
  const title = 'Retreat Centers - Brahma Kumaris Rajyog Meditation Centers';
  const description = `Find and explore ${retreatCenters.length} Brahma Kumaris ${centersWord} ${where}. View locations, contact information, and more.`;

  const canonicalUrl = 'https://www.brahmakumaris.com/centers/retreat';

  return {
    title,
    description,
    keywords: 'Brahma Kumaris, retreat centers, spiritual retreats, meditation retreats, India',
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      type: 'website',
      url: canonicalUrl,
      images: [
        {
          url: generateOgImageUrl({
            title: 'Retreat Centers',
            type: 'retreat',
            stats: [
              { value: retreatCenters.length, label: centersWord },
              { value: stateCount, label: stateCount === 1 ? 'state' : 'states' },
            ],
          }),
          width: 1200,
          height: 630,
          alt: 'Brahma Kumaris Retreat Centers',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

// Load retreat centers from Strapi via serverCenterData
async function loadRetreatCentersFromFile() {
  return getRetreatCenters();
}

export default async function RetreatCentersPage() {
  try {
    // Get all retreat centers by directly reading from file
    const retreatCenters = await loadRetreatCentersFromFile();
    
    // Centers are already sorted in the loadRetreatCentersFromFile function
    const sortedCenters = retreatCenters;

    return (
      <div className="container mx-auto px-4 py-8">
        {/* Breadcrumb Navigation */}
        <nav className="flex mb-6 text-sm">
          <ol className="flex items-center space-x-2">
            <li>
              <Link href="/" className="text-neutral-500 hover:text-primary">
                Home
              </Link>
            </li>
            <li className="flex items-center">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-neutral-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </li>
            <li>
              <span className="font-medium text-primary">
                Retreat Centers
              </span>
            </li>
          </ol>
        </nav>
        
        <h1 className="text-3xl font-bold spiritual-text-gradient mb-2">Brahma Kumaris Retreat Centers</h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-6">
          {retreatCenters.length} dedicated retreat {retreatCenters.length === 1 ? 'center' : 'centers'} across India for spiritual renewal and meditation practice
        </p>
        
        {retreatCenters.length > 0 ? (
          <RetreatPageClient centers={sortedCenters} />
        ) : (
          <div className="bg-light p-8 rounded-lg shadow-md text-center border border-neutral-200">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-16 w-16 mx-auto text-neutral-400 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <h2 className="text-2xl font-bold mb-4 text-neutral-700">No Retreat Centers Found</h2>
            <p className="text-neutral-600 mb-6">
              We are currently unable to load the retreat centers. Please try again later.
            </p>
            
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link href="/" className="btn-primary">
                View All Centers
              </Link>
            </div>
          </div>
        )}
      </div>
    );
  } catch (error) {
    logger.error('Error in RetreatCentersPage:', error);
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="bg-red-50 border border-red-200 rounded-lg p-8 text-center">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-16 w-16 mx-auto text-red-400 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <h2 className="text-2xl font-bold mb-4 text-red-700">Error Loading Retreat Centers</h2>
          <p className="text-red-600 mb-6">
            We encountered an error while loading the retreat centers. Please try again later.
          </p>
          <div className="flex justify-center">
            <Link href="/" className="btn-primary">
              Return to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }
}

// Helper functions
function formatAddress(center: Center) {
  if (!center.address) return 'Address not available';
  
  const { line1, line2, line3, city, pincode } = center.address;
  const addressParts = [];
  
  if (line1) addressParts.push(line1);
  if (line2) addressParts.push(line2);
  if (line3) addressParts.push(line3);
  if (city) addressParts.push(city);
  if (pincode) addressParts.push(pincode);
  if (center.state) addressParts.push(center.state);
  if (center.region) addressParts.push(center.region);
  
  return addressParts.length > 0 ? addressParts.join(', ') : 'Address not available';
}

function getGoogleMapsUrl(center: Center) {
  const formattedAddress = formatAddress(center);
  
  if (center.coords && center.coords.length === 2) {
    const [lat, lng] = center.coords;
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  } else {
    // If no coordinates, just use the address
    const address = encodeURIComponent(formattedAddress);
    return `https://www.google.com/maps/dir/?api=1&destination=${address}`;
  }
} 