// Offline only. Build against Embree 4, then run build-car-ao.mjs.
// stdin: counts, positions, normals and occluder indices (all 32-bit LE).
// stdout: cosine-weighted environment visibility, one byte per vertex.
#include <embree4/rtcore.h>
#include <cmath>
#include <cstdio>
#include <vector>
#include <cstdint>
#include <algorithm>
struct V {
    float x,y,z;
    V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
    V operator*(float a)const{return {x*a,y*a,z*a};}
    V cross(V b)const{return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
    V unit()const{return (*this)*(1.f/std::max(1e-10f,std::sqrt(x*x+y*y+z*z)));}
};
int main(){
    uint32_t nv,ni;
    if(!fread(&nv,4,1,stdin)||!fread(&ni,4,1,stdin)||!nv||!ni||ni%3)return 1;
    auto device=rtcNewDevice(nullptr);
    auto scene=rtcNewScene(device);
    auto mesh=rtcNewGeometry(device,RTC_GEOMETRY_TYPE_TRIANGLE);
    auto pos=(V*)rtcSetNewGeometryBuffer(mesh,RTC_BUFFER_TYPE_VERTEX,0,RTC_FORMAT_FLOAT3,sizeof(V),nv);
    auto idx=(unsigned*)rtcSetNewGeometryBuffer(mesh,RTC_BUFFER_TYPE_INDEX,0,RTC_FORMAT_UINT3,12,ni/3);
    std::vector<V> normals(nv);
    if(fread(pos,sizeof(V),nv,stdin)!=nv||fread(normals.data(),sizeof(V),nv,stdin)!=nv||fread(idx,4,ni,stdin)!=ni)return 2;
    if(*std::max_element(idx,idx+ni)>=nv)return 3;
    rtcCommitGeometry(mesh);
    rtcAttachGeometry(scene,mesh);
    rtcCommitScene(scene);
    if(rtcGetDeviceError(device)!=RTC_ERROR_NONE)return 4;
    // Golden-angle disk, lifted to a cosine-distributed hemisphere.
    constexpr int samples=96;
    V rays[samples];
    for(int j=0;j<samples;j++){
        float r=std::sqrt((j+.5f)/samples),a=2.39996323f*j;
        rays[j]={r*std::cos(a),r*std::sin(a),std::sqrt(1-r*r)};
    }
    std::vector<unsigned char> out(nv);
    #pragma omp parallel for schedule(dynamic,512)
    for(int i=0;i<int(nv);i++){
        V n=normals[i].unit();
        V u=(std::abs(n.y)<.95f?V{0,1,0}:V{1,0,0}).cross(n).unit(),v=n.cross(u);
        V o=pos[i]+n*.002f;
        float blocked=0;
        for(const V& s:rays){
            V dir=u*s.x+v*s.y+n*s.z;
            RTCRayHit hit{};
            auto &ray=hit.ray;
            ray.org_x=o.x;ray.org_y=o.y;ray.org_z=o.z;
            ray.dir_x=dir.x;ray.dir_y=dir.y;ray.dir_z=dir.z;
            ray.mask=~0u;ray.tnear=.001f;ray.tfar=1.1f;
            hit.hit.geomID=RTC_INVALID_GEOMETRY_ID;
            rtcIntersect1(scene,&hit);
            if(hit.hit.geomID!=RTC_INVALID_GEOMETRY_ID){
                const float d=ray.tfar/1.1f;
                blocked+=(1-d*d)*(1-d*d);
            }
        }
        out[i]=std::lround(255.f*(1-blocked/samples));
    }
    rtcReleaseGeometry(mesh);rtcReleaseScene(scene);rtcReleaseDevice(device);
    return fwrite(out.data(),1,nv,stdout)==nv?0:5;
}
