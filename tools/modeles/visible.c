// Triangles vus depuis des points, six faces de cube à 90° (tampon de profondeur).
// visible sommets(f32) triangles(i32) yeux(f32) nbTri nbYeux px sortie(u8 par triangle)
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
static void*lire(const char*f,long*n){FILE*h=fopen(f,"rb");fseek(h,0,SEEK_END);*n=ftell(h);rewind(h);void*p=malloc(*n);if(fread(p,1,*n,h)!=(size_t)*n)exit(2);fclose(h);return p;}
int main(int c,char**a){long n;float*V=lire(a[1],&n);long nv=n/12;int*F=lire(a[2],&n);float*Y=lire(a[3],&n);int nt=atoi(a[4]),ny=atoi(a[5]),W=atoi(a[6]);
 unsigned char*o=calloc(nt,1);float*Z=malloc(4L*W*W),*S=malloc(12*nv);int*id=malloc(4L*W*W);
 for(int e=0;e<ny;e++)for(int d=0;d<6;d++){for(long i=0;i<(long)W*W;i++){Z[i]=0;id[i]=-1;}
  int ax=d/2;float sg=d&1?-1:1;int u=(ax+1)%3,v=(ax+2)%3;
  for(long i=0;i<nv;i++){float q[3];for(int k=0;k<3;k++)q[k]=V[i*3+k]-Y[e*3+k];float D=sg*q[ax];S[i*3+2]=D;S[i*3]=W*.5f*(1+q[u]/D);S[i*3+1]=W*.5f*(1+q[v]/D);}
  for(int t=0;t<nt;t++){float*A=S+F[t*3]*3L,*B=S+F[t*3+1]*3L,*C=S+F[t*3+2]*3L;if(A[2]<.01f||B[2]<.01f||C[2]<.01f)continue;
   float x0=fminf(A[0],fminf(B[0],C[0])),x1=fmaxf(A[0],fmaxf(B[0],C[0])),y0=fminf(A[1],fminf(B[1],C[1])),y1=fmaxf(A[1],fmaxf(B[1],C[1]));if(x1<0||y1<0||x0>=W||y0>=W)continue;
   float ar=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);if(fabsf(ar)<1e-12f)continue;
   int X0=fmaxf(0,floorf(x0)),X1=fminf(W-1,ceilf(x1)),Y0=fmaxf(0,floorf(y0)),Y1=fminf(W-1,ceilf(y1));
   for(int y=Y0;y<=Y1;y++)for(int x=X0;x<=X1;x++){float px=x+.5f,py=y+.5f,b=((px-A[0])*(C[1]-A[1])-(py-A[1])*(C[0]-A[0]))/ar,g=((B[0]-A[0])*(py-A[1])-(B[1]-A[1])*(px-A[0]))/ar,h=1-b-g;if(b<0||g<0||h<0)continue;float z=h/A[2]+b/B[2]+g/C[2];long k=(long)y*W+x;if(z>Z[k]){Z[k]=z;id[k]=t;}}}
  for(long i=0;i<(long)W*W;i++)if(id[i]>=0)o[id[i]]=1;}
 FILE*h=fopen(a[7],"wb");fwrite(o,1,nt,h);fclose(h);return 0;}
